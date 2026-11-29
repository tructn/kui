//! When a consumer group was last active and when its oldest retained record
//! was written, read from the group's partition of `__consumer_offsets`.
//!
//! Kafka stores no creation time or creator for a group. The coordinator does
//! append a record to `__consumer_offsets` on every commit and membership
//! change, and the record's own timestamp is when it was written.

use std::collections::{HashMap, HashSet};
use std::time::{Duration, Instant};

use rdkafka::consumer::Consumer;
use rdkafka::error::KafkaError;
use rdkafka::{Message, Offset, TopicPartitionList};

use crate::connection::{KafkaConsumer, explain};
use crate::metadata::partition_ids;
use crate::offsets::watermarks;
use crate::{Error, Result};

pub const OFFSETS_TOPIC: &str = "__consumer_offsets";

/// Most records read from one partition. A busy cluster can hold millions per
/// partition; the tail is what matters for "last commit".
const RECORD_BUDGET: i64 = 200_000;
const SCAN_TIMEOUT: Duration = Duration::from_secs(20);

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct GroupActivity {
    /// Write time of the newest offset commit, in epoch milliseconds.
    pub last_commit_ms: Option<i64>,
    /// Write time of the oldest record still retained for the group. `None`
    /// when the partition was too large to read from its start.
    pub first_seen_ms: Option<i64>,
}

/// Scans the group's `__consumer_offsets` partition.
pub fn scan(consumer: &KafkaConsumer, group: &str) -> Result<GroupActivity> {
    let count = partition_count(consumer)?;
    if count == 0 {
        return Ok(GroupActivity::default());
    }
    let ranges = ranges(consumer, &[coordinator_partition(group, count)])?;
    let mut acc = Acc::default();
    read(consumer, &ranges, |_, key, live, ts| {
        if let Some(RecordKey { version, group: key_group }) = parse_key(key)
            && key_group == group
        {
            acc.record(version, live, ts);
        }
    })?;
    Ok(acc.finish(ranges.first().is_none_or(|r| r.from_start)))
}

/// Scans every partition of `__consumer_offsets` once and reports every group
/// found. On a very large cluster the scan may stop at its time limit, leaving
/// some groups' times older than they are.
pub fn scan_all(consumer: &KafkaConsumer) -> Result<HashMap<String, GroupActivity>> {
    let count = partition_count(consumer)?;
    let ranges = ranges(consumer, &(0..count).collect::<Vec<_>>())?;
    let from_start: HashMap<i32, bool> = ranges.iter().map(|r| (r.partition, r.from_start)).collect();
    let mut groups: HashMap<String, (Acc, i32)> = HashMap::new();
    read(consumer, &ranges, |partition, key, live, ts| {
        if let Some(RecordKey { version, group }) = parse_key(key) {
            groups.entry(group.to_string()).or_insert_with(|| (Acc::default(), partition)).0.record(version, live, ts);
        }
    })?;
    Ok(groups
        .into_iter()
        .map(|(group, (acc, partition))| (group, acc.finish(from_start.get(&partition).copied().unwrap_or(false))))
        .collect())
}

fn partition_count(consumer: &KafkaConsumer) -> Result<i32> {
    let ids = partition_ids(consumer, OFFSETS_TOPIC)?;
    i32::try_from(ids.len()).map_err(|_| Error::msg("Too many __consumer_offsets partitions"))
}

/// The offsets to read from one partition.
struct Range {
    partition: i32,
    start: i64,
    high: i64,
    /// Whether `start` is the first retained record, so the oldest one is known.
    from_start: bool,
}

/// The tail of each partition, at most `RECORD_BUDGET` records, skipping empty ones.
fn ranges(consumer: &KafkaConsumer, partitions: &[i32]) -> Result<Vec<Range>> {
    let keys: Vec<_> = partitions.iter().map(|&p| (OFFSETS_TOPIC.to_string(), p)).collect();
    let marks = watermarks(consumer, &keys)?;
    Ok(keys
        .iter()
        .filter_map(|key| {
            let marks = marks.get(key)?;
            let start = marks.low.max(marks.high - RECORD_BUDGET);
            (start < marks.high).then_some(Range {
                partition: key.1,
                start,
                high: marks.high,
                from_start: start == marks.low,
            })
        })
        .collect())
}

/// Calls `on_record(partition, key, is_live, timestamp_ms)` for every keyed record in `ranges`.
fn read(consumer: &KafkaConsumer, ranges: &[Range], mut on_record: impl FnMut(i32, &[u8], bool, i64)) -> Result<()> {
    if ranges.is_empty() {
        return Ok(());
    }
    let mut assignment = TopicPartitionList::new();
    for r in ranges {
        assignment.add_partition_offset(OFFSETS_TOPIC, r.partition, Offset::Offset(r.start))?;
    }
    consumer.assign(&assignment)?;

    let mut pending: HashSet<i32> = ranges.iter().map(|r| r.partition).collect();
    let deadline = Instant::now() + SCAN_TIMEOUT;
    while !pending.is_empty() && Instant::now() < deadline {
        match consumer.poll(Duration::from_millis(200)) {
            None => {}
            Some(Ok(m)) => {
                if let (Some(key), Some(ts)) = (m.key(), m.timestamp().to_millis()) {
                    on_record(m.partition(), key, m.payload().is_some(), ts);
                }
                if ranges.iter().any(|r| r.partition == m.partition() && m.offset() + 1 >= r.high) {
                    pending.remove(&m.partition());
                }
            }
            Some(Err(KafkaError::PartitionEOF(partition))) => {
                pending.remove(&partition);
            }
            Some(Err(e)) => return Err(explain(consumer, e)),
        }
    }
    Ok(())
}

/// Folds one group's records into a [`GroupActivity`].
#[derive(Default)]
struct Acc {
    last_commit_ms: Option<i64>,
    first_seen_ms: Option<i64>,
}

impl Acc {
    /// `live` is false for a tombstone, which deletes the record's key.
    fn record(&mut self, version: i16, live: bool, timestamp_ms: i64) {
        if !live {
            return;
        }
        self.first_seen_ms = Some(self.first_seen_ms.map_or(timestamp_ms, |t| t.min(timestamp_ms)));
        if is_offset_commit(version) {
            self.last_commit_ms = Some(self.last_commit_ms.map_or(timestamp_ms, |t| t.max(timestamp_ms)));
        }
    }

    fn finish(self, from_start: bool) -> GroupActivity {
        GroupActivity { last_commit_ms: self.last_commit_ms, first_seen_ms: self.first_seen_ms.filter(|_| from_start) }
    }
}

/// The `__consumer_offsets` partition holding `group`'s records, the same
/// function the broker uses: Java's `String.hashCode` made non-negative.
pub fn coordinator_partition(group: &str, partitions: i32) -> i32 {
    let hash = group.encode_utf16().fold(0i32, |h, unit| h.wrapping_mul(31).wrapping_add(i32::from(unit)));
    (hash & 0x7fff_ffff) % partitions
}

#[derive(Debug, PartialEq, Eq)]
struct RecordKey<'a> {
    /// 0 and 1 are offset commits; every later version is group metadata.
    version: i16,
    group: &'a str,
}

/// Every key starts with an int16 version and the group id as an int16-length string.
fn parse_key(key: &[u8]) -> Option<RecordKey<'_>> {
    let version = i16::from_be_bytes(key.get(..2)?.try_into().ok()?);
    let len = usize::try_from(i16::from_be_bytes(key.get(2..4)?.try_into().ok()?)).ok()?;
    let group = std::str::from_utf8(key.get(4..4 + len)?).ok()?;
    Some(RecordKey { version, group })
}

fn is_offset_commit(version: i16) -> bool {
    matches!(version, 0 | 1)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn key(version: i16, group: &str, rest: &[u8]) -> Vec<u8> {
        let mut bytes = version.to_be_bytes().to_vec();
        bytes.extend((group.len() as i16).to_be_bytes());
        bytes.extend(group.as_bytes());
        bytes.extend(rest);
        bytes
    }

    #[test]
    fn partition_matches_java_hash_code() {
        // "abc".hashCode() == 96354
        assert_eq!(coordinator_partition("abc", 50), 96354 % 50);
        assert_eq!(coordinator_partition("", 50), 0);
        // "polygenelubricants".hashCode() == Integer.MIN_VALUE, which must still map into range.
        assert!((0..50).contains(&coordinator_partition("polygenelubricants", 50)));
    }

    #[test]
    fn parses_offset_commit_and_metadata_keys() {
        assert_eq!(parse_key(&key(1, "orders", b"\0\x01t\0\0\0\0")), Some(RecordKey { version: 1, group: "orders" }));
        assert_eq!(parse_key(&key(2, "orders", b"")), Some(RecordKey { version: 2, group: "orders" }));
        assert_eq!(parse_key(&[0, 1, 0]), None);
        assert_eq!(parse_key(&[0, 1, 0, 9, b'a']), None);
        assert_eq!(parse_key(&[0, 1, 0xff, 0xff]), None);
    }

    #[test]
    fn tracks_newest_commit_and_oldest_live_record() {
        let mut acc = Acc::default();
        acc.record(2, true, 1_000);
        acc.record(1, true, 5_000);
        acc.record(1, true, 3_000);
        acc.record(1, false, 9_500);
        assert_eq!(acc.finish(true), GroupActivity { last_commit_ms: Some(5_000), first_seen_ms: Some(1_000) });
    }

    #[test]
    fn first_seen_is_unknown_when_the_start_was_skipped() {
        let mut acc = Acc::default();
        acc.record(1, true, 5_000);
        assert_eq!(acc.finish(false), GroupActivity { last_commit_ms: Some(5_000), first_seen_ms: None });
    }
}
