//! Reads ranges of one topic with a throwaway consumer: manual assignment, no group, no commits,
//! so reading never affects a real consumer group. Browsing, searching, exporting and charting
//! all go through here.

use std::collections::{HashMap, HashSet};
use std::time::{Duration, Instant};

use rdkafka::consumer::Consumer;
use rdkafka::error::KafkaError;
use rdkafka::message::BorrowedMessage;
use rdkafka::{Message as _, Offset, TopicPartitionList};

use super::codec::{Budget, MAX_HEADERS, Mode, PAGE_BYTE_BUDGET, decode_within, headers_text};
use super::headers;
use super::model::{BrowseRequest, ChartStop, Message, MessageHeader, StartFrom};
use super::query;
use super::window::{Cursor, PartitionRead, ReadWindow, merge_page, page_window, remaining, start_position};
use crate::error::{Error, Result};
use kui_kafka::connection::explain;
use kui_kafka::metadata::partition_ids;
use kui_kafka::offsets::{PartitionKey, Watermarks, offsets_at, watermarks};
use kui_kafka::{KafkaClients, KafkaConsumer, TIMEOUT, new_consumer_with};

/// Reads raw pages of one topic's planned partitions.
pub(super) struct PageReader<'a> {
    pub(super) consumer: &'a KafkaConsumer,
    pub(super) topic: &'a str,
    pub(super) partitions: &'a [PartitionPlan],
    pub(super) backward: bool,
    pub(super) mode: Mode,
}

/// Most displayed text an export read may hold at once, across all partitions.
const EXPORT_READ_BYTES: usize = 64 * 1024 * 1024;

/// Runs `attempt` with `size`, halving it each time the attempt reports it went over its byte
/// cap (`None`). Size 1 is never refused, so every read takes at least one message per partition.
fn within_bytes<T>(size: usize, mut attempt: impl FnMut(usize) -> Result<Option<T>>) -> Result<T> {
    let mut size = size;
    loop {
        if let Some(done) = attempt(size)? {
            return Ok(done);
        }
        size = (size / 2).max(1);
    }
}

impl PageReader<'_> {
    /// Displayed text one `read` may hold.
    fn budget(&self) -> usize {
        if self.mode == Mode::Export { usize::MAX } else { PAGE_BYTE_BUDGET }
    }

    /// Up to `size` messages from `cursor` (a position for every partition), and
    /// the cursor after them, or `None` when nothing is left.
    ///
    /// An export holds whole payloads from every partition at once, so it retries with a smaller
    /// page when a read goes over `EXPORT_READ_BYTES`; the page is then shorter, never skipped.
    pub(super) fn read(
        &self,
        cursor: &Cursor,
        size: usize,
        mut retained: Option<&mut Retained>,
    ) -> Result<(Vec<Message>, Option<Cursor>)> {
        within_bytes(size, |size| self.read_once(cursor, size, retained.as_deref_mut()))
    }

    /// `None` when an export read went over its byte cap (never at size 1).
    fn read_once(
        &self,
        cursor: &Cursor,
        size: usize,
        retained: Option<&mut Retained>,
    ) -> Result<Option<(Vec<Message>, Option<Cursor>)>> {
        let backward = self.backward;
        let windows: HashMap<i32, ReadWindow> = self
            .partitions
            .iter()
            .filter_map(|p| Some((p.id, page_window(cursor[&p.id], p.marks, size as i64, backward)?)))
            .collect();
        let mut by_partition: HashMap<i32, Vec<Message>> = HashMap::new();
        if !windows.is_empty() {
            let mut assignment = TopicPartitionList::new();
            for (partition, window) in &windows {
                assignment.add_partition_offset(self.topic, *partition, Offset::Offset(window.start))?;
            }
            self.consumer.assign(&assignment)?;
            let cap = if self.mode == Mode::Export && size > 1 { EXPORT_READ_BYTES } else { usize::MAX };
            let Some(read) = read_until_done(
                self.consumer,
                windows.clone(),
                &mut Budget::new(self.budget()),
                self.mode,
                retained,
                cap,
            )?
            else {
                return Ok(None);
            };
            for message in read {
                by_partition.entry(message.partition).or_default().push(message);
            }
        }

        let reads = windows
            .into_iter()
            .map(|(partition, window)| {
                let mut messages = by_partition.remove(&partition).unwrap_or_default();
                messages.sort_by_key(|m| m.offset);
                PartitionRead { partition, window, messages }
            })
            .collect();
        let (messages, mut next) = merge_page(reads, size, backward);

        // Partitions that had nothing to read stay where they were.
        for p in self.partitions {
            next.entry(p.id).or_insert_with(|| cursor[&p.id].clamp(p.marks.low, p.marks.high));
        }
        let more = self.partitions.iter().any(|p| remaining(next[&p.id], p.marks, backward) > 0);
        Ok(Some((messages, more.then_some(next))))
    }
}

/// Hands every message of `range` to `visit` with its whole payload, `range.page_size` at a time
/// from the range's start, and drops it, so only one chunk is held. Stops at the end of the
/// range, after `limit` messages or at `deadline`, and returns how many were read and why.
pub(super) fn scan_range(
    consumer: &KafkaConsumer,
    range: &BrowseRequest,
    limit: usize,
    deadline: Instant,
    mut visit: impl FnMut(&Message),
) -> Result<(u64, ChartStop)> {
    let partitions = plan_partitions(consumer, range)?;
    let reader = PageReader {
        consumer,
        topic: &range.topic,
        partitions: &partitions,
        backward: range.from == StartFrom::Latest,
        mode: Mode::Export,
    };
    let mut cursor: Cursor = partitions.iter().map(|p| (p.id, p.start)).collect();
    let mut scanned = 0usize;
    let stop = loop {
        let (raw, next) = reader.read(&cursor, range.page_size.min(limit - scanned), None)?;
        scanned += raw.len();
        raw.iter().for_each(&mut visit);
        let Some(next) = next else { break ChartStop::End };
        // No progress means it could spin forever; treat it like the end of the range.
        if raw.is_empty() && next == cursor {
            break ChartStop::End;
        }
        cursor = next;
        if scanned >= limit {
            break ChartStop::Limit;
        }
        if Instant::now() >= deadline {
            break ChartStop::Time;
        }
    };
    Ok((scanned as u64, stop))
}

pub(super) fn browsing_consumer(clients: &KafkaClients) -> Result<KafkaConsumer> {
    browsing_consumer_for(&clients.cluster)
}

fn browsing_consumer_for(cluster: &kui_kafka::ClusterConfig) -> Result<KafkaConsumer> {
    let group = format!("kui-browser-{}", uuid::Uuid::new_v4());
    Ok(new_consumer_with(cluster, &group, |cfg| {
        cfg.set("enable.partition.eof", "true");
    })?)
}

/// A requested partition, its watermarks, and where the first page starts in it.
pub(super) struct PartitionPlan {
    pub(super) id: i32,
    pub(super) marks: Watermarks,
    pub(super) start: i64,
}

pub(super) fn plan_partitions(consumer: &KafkaConsumer, request: &BrowseRequest) -> Result<Vec<PartitionPlan>> {
    let keys: Vec<PartitionKey> = partition_ids(consumer, &request.topic)?
        .into_iter()
        .filter(|id| request.partition.is_none_or(|wanted| wanted == *id))
        .map(|id| (request.topic.clone(), id))
        .collect();
    if keys.is_empty() {
        return Err(Error::msg("No matching partitions"));
    }

    let marks = watermarks(consumer, &keys)?;
    let seeks: HashMap<PartitionKey, i64> = match request.from {
        StartFrom::Offset => {
            let offset = request.value.ok_or_else(|| Error::msg("Offset is required"))?;
            keys.iter().map(|k| (k.clone(), offset)).collect()
        }
        StartFrom::Timestamp => {
            let ts = request.value.ok_or_else(|| Error::msg("Timestamp is required"))?;
            offsets_at(consumer, &keys, Offset::Offset(ts))?
        }
        StartFrom::Latest | StartFrom::Earliest => HashMap::new(),
    };

    Ok(keys
        .iter()
        .map(|key| {
            let marks = marks.get(key).copied().unwrap_or_default();
            PartitionPlan { id: key.1, marks, start: start_position(request.from, marks, seeks.get(key).copied()) }
        })
        .collect())
}

/// Polls until every partition has reached the end of its window, or we time out.
fn read_until_done(
    consumer: &KafkaConsumer,
    mut pending: HashMap<i32, ReadWindow>,
    budget: &mut Budget,
    mode: Mode,
    mut retained: Option<&mut Retained>,
    byte_cap: usize,
) -> Result<Option<Vec<Message>>> {
    let mut messages = Vec::new();
    let mut held = 0usize;
    let deadline = Instant::now() + TIMEOUT;

    while !pending.is_empty() && Instant::now() < deadline {
        match consumer.poll(Duration::from_millis(200)) {
            None => {}
            Some(Err(KafkaError::PartitionEOF(partition))) => {
                pending.remove(&partition);
            }
            Some(Err(e)) => return Err(explain(consumer, e).into()),
            Some(Ok(m)) => {
                let Some(window) = pending.get(&m.partition()).copied() else {
                    continue;
                };
                if m.offset() < window.end {
                    let message = to_message(&m, budget, mode);
                    if let Some(retained) = retained.as_deref_mut() {
                        retained.keep_if_cut(&message, &m);
                    }
                    held += displayed_bytes(&message);
                    messages.push(message);
                    if held > byte_cap {
                        return Ok(None);
                    }
                }
                // Compacted/transactional topics can skip offsets, so compare with `>=`.
                if m.offset() + 1 >= window.end {
                    pending.remove(&m.partition());
                }
            }
        }
    }
    Ok(Some(messages))
}

/// Raw key/value bytes of messages whose displayed text was cut, so a search can run on the
/// whole payload. Dropped after every chunk. Holds at most `RETAINED_LIMIT`: a cut message that
/// doesn't fit is listed in `overflow` instead, and the chunk ends before it (`scan_chunk`'s
/// `defer`), so the next chunk starts there. Matching never uses a cut prefix.
type RawKeyValue = (Option<Vec<u8>>, Option<Vec<u8>>);

pub(super) struct Retained {
    left: usize,
    pub(super) bytes: HashMap<(i32, i64), RawKeyValue>,
    pub(super) overflow: HashSet<(i32, i64)>,
}

/// Raw bytes held per search chunk. A single message larger than this is still matched whole
/// (fetched alone, bounded by the broker's message.max.bytes).
const RETAINED_LIMIT: usize = 64 * 1024 * 1024;

impl Retained {
    pub(super) fn new() -> Self {
        Self { left: RETAINED_LIMIT, bytes: HashMap::new(), overflow: HashSet::new() }
    }

    fn keep_if_cut(&mut self, message: &Message, raw: &BorrowedMessage<'_>) {
        if !message.key.iter().chain(message.value.iter()).any(|p| p.truncated) {
            return;
        }
        let at = (message.partition, message.offset);
        let size = raw.key().map_or(0, <[u8]>::len) + raw.payload().map_or(0, <[u8]>::len);
        if size <= self.left {
            self.left -= size;
            self.bytes.insert(at, (raw.key().map(<[u8]>::to_vec), raw.payload().map(<[u8]>::to_vec)));
        } else {
            self.overflow.insert(at);
        }
    }
}

/// Evaluates `query` on the message's whole payloads, not the cut text the UI gets.
pub(super) fn matches_full(query: &query::Query, message: &Message, retained: &Retained) -> bool {
    let Some((key, value)) = retained.bytes.get(&(message.partition, message.offset)) else {
        return query.matches(message);
    };
    let whole = |bytes: &Option<Vec<u8>>| bytes.as_deref().map(|b| decode_within(b, &mut Budget::unlimited()));
    query.matches(&Message {
        partition: message.partition,
        offset: message.offset,
        timestamp: message.timestamp,
        key: whole(key),
        value: whole(value),
        headers: message.headers.iter().map(|h| MessageHeader { key: h.key.clone(), value: h.value.clone() }).collect(),
    })
}

pub(super) fn to_message(m: &BorrowedMessage<'_>, budget: &mut Budget, mode: Mode) -> Message {
    let mut whole = Budget::unlimited();
    let payload_budget = if mode == Mode::Page { &mut *budget } else { &mut whole };
    let key = m.key().map(|k| decode_within(k, payload_budget));
    let value = m.payload().map(|v| decode_within(v, payload_budget));
    let limit = if mode == Mode::Export { usize::MAX } else { MAX_HEADERS };
    let headers = m
        .headers()
        .map(|hs| {
            let (raw, total) = headers::read(hs, limit);
            headers_text(raw, total, mode, budget)
        })
        .unwrap_or_default();

    Message { partition: m.partition(), offset: m.offset(), timestamp: m.timestamp().to_millis(), key, value, headers }
}

/// Text bytes a message adds to a page (what goes over IPC).
pub(super) fn displayed_bytes(m: &Message) -> usize {
    let payloads = m.key.iter().chain(m.value.iter()).map(|p| p.text.len()).sum::<usize>();
    payloads + m.headers.iter().map(|h| h.key.len() + h.value.as_ref().map_or(0, String::len)).sum::<usize>()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn message(offset: i64) -> Message {
        Message { partition: 0, offset, timestamp: None, key: None, value: None, headers: Vec::new() }
    }

    #[test]
    fn a_read_over_its_byte_cap_is_retried_smaller_until_it_fits_and_size_one_always_goes_through() {
        let mut tried = Vec::new();
        let got = within_bytes(100, |size| {
            tried.push(size);
            Ok((size <= 12).then_some(size))
        })
        .unwrap();
        assert_eq!((got, tried), (12, vec![100, 50, 25, 12]));
        let mut tried = Vec::new();
        let got = within_bytes(8, |size| {
            tried.push(size);
            Ok((size == 1).then_some(size))
        })
        .unwrap();
        assert_eq!((got, tried), (1, vec![8, 4, 2, 1]));
    }

    #[test]
    fn a_bad_property_never_echoes_its_value_when_creating_the_browsing_consumer() {
        let cluster: kui_kafka::ClusterConfig = serde_json::from_value(serde_json::json!({
            "name": "c", "bootstrapServers": "localhost:9092",
            "properties": { "session.timeout.ms": "hunter2-not-a-number" }
        }))
        .unwrap();
        let err = browsing_consumer_for(&cluster).err().expect("a bad property is rejected").to_string();
        assert!(!err.contains("hunter2"), "{err}");
        assert!(err.contains("session.timeout.ms"), "{err}");
    }

    #[test]
    fn search_matches_the_whole_payload_not_the_cut_text() {
        let q = query::optional(Some("value.status = 'ok'")).unwrap().unwrap();
        let body = format!("{{\"pad\":\"{}\",\"status\":\"ok\"}}", "x".repeat(5000));
        let mut shown = decode_within(body.as_bytes(), &mut Budget::new(0));
        assert!(shown.truncated);
        shown.size = body.len();
        let mut m = message(7);
        m.value = Some(shown);
        assert!(!q.matches(&m), "the cut text alone must not match");

        let mut retained = Retained::new();
        assert!(!matches_full(&q, &m, &retained));
        retained.bytes.insert((0, 7), (None, Some(body.into_bytes())));
        assert!(matches_full(&q, &m, &retained));
        let not = query::optional(Some("value.status != 'ok'")).unwrap().unwrap();
        assert!(!matches_full(&not, &m, &retained));
    }
}
