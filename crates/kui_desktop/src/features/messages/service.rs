use std::fs::File;
use std::io::{BufWriter, Write};
use std::path::Path;
use std::sync::Arc;
use std::time::{Duration, Instant};

use kui_dataviz::Chart;
use rdkafka::consumer::Consumer;
use rdkafka::error::KafkaError;
use rdkafka::message::{Header, OwnedHeaders, OwnedMessage};
use rdkafka::producer::FutureRecord;
use rdkafka::{Message as _, Offset, TopicPartitionList};

use super::codec::{Budget, Mode, PAGE_BYTE_BUDGET, shrink};
use super::export::ExportWriter;
use super::model::{
    BrowsePage, BrowseRequest, ChartData, ChartRequest, CopyRequest, Delivered, ExportRequest, ExportSource, Message,
    ProduceRequest, StartFrom, TailRequest,
};
use super::query;
use super::reader::{
    PageReader, Retained, browsing_consumer, displayed_bytes, matches_full, plan_partitions, scan_range, to_message,
};
use super::window::{Cursor, remaining, resume_after};
use crate::blocking::run_blocking;
use crate::error::{Error, Result};
use crate::tasks::CancelToken;
use kui_kafka::connection::explain;
use kui_kafka::metadata::{ensure_writable, partition_ids};
use kui_kafka::{KafkaClients, KafkaConsumer, TIMEOUT, fetch_one};

const MAX_PAGE_SIZE: usize = 1000;
/// Export pages hold full payloads (nothing is truncated in a file), so keep them small.
const EXPORT_PAGE_SIZE: usize = 100;

/// Reads one page of messages, continuing from `request.cursor` if given.
///
/// Each partition reads at most one page's worth from its cursor; the reads are
/// merged by time (see `window::merge_page`). Uses a fresh consumer with manual
/// partition assignment and no commits, so browsing never affects a real consumer group.
pub fn browse(clients: &KafkaClients, request: &BrowseRequest) -> Result<BrowsePage> {
    browse_with(&browsing_consumer(clients)?, request, Mode::Page)
}

/// `browse` on an existing browsing consumer, so several pages can share one.
fn browse_with(consumer: &KafkaConsumer, request: &BrowseRequest, mode: Mode) -> Result<BrowsePage> {
    // Parse first: a typo should fail fast, before any reading.
    let query = query::optional(request.query.as_deref())?;
    let size = request.page_size.clamp(1, MAX_PAGE_SIZE);
    let backward = request.from == StartFrom::Latest;

    let partitions = plan_partitions(consumer, request)?;
    let total = partitions.iter().map(|p| remaining(p.start, p.marks, backward)).sum();
    let start: Cursor = partitions
        .iter()
        .map(|p| (p.id, request.cursor.as_ref().and_then(|c| c.get(&p.id)).copied().unwrap_or(p.start)))
        .collect();
    let reader = PageReader { consumer, topic: &request.topic, partitions: &partitions, backward, mode };

    let Some(query) = query else {
        let (messages, next) = reader.read(&start, size, None)?;
        return Ok(BrowsePage { messages, total, next, scanned: None });
    };

    // Search: read raw pages and keep the matches until the page is full, the
    // topic ends, or the budget runs out (the UI offers to keep going from `next`).
    let deadline = Instant::now() + SEARCH_TIME_BUDGET;
    let mut matches = Vec::with_capacity(size);
    let mut scanned = 0u64;
    let mut page_bytes = 0usize;
    let limits = ScanLimits { size, deadline, byte_cap: PAGE_BYTE_BUDGET };
    // A file's chunks hold whole payloads, so they stay small.
    let chunk = if mode == Mode::Export { EXPORT_PAGE_SIZE } else { SEARCH_CHUNK };
    let mut cursor = start;
    loop {
        let mut retained = Retained::new();
        let (raw, next) = reader.read(&cursor, chunk, (mode != Mode::Export).then_some(&mut retained))?;
        // The chunk's first message is always matched, so it is never left without its whole payload.
        if let Some(first) = raw.first().map(|m| (m.partition, m.offset))
            && retained.overflow.remove(&first)
        {
            let whole = fetch_one(consumer, &request.topic, first.0, first.1, |m| {
                (m.key().map(<[u8]>::to_vec), m.payload().map(<[u8]>::to_vec))
            })?;
            retained.bytes.insert(first, whole);
        }
        let (consumed, stop) = scan_chunk(
            raw,
            &mut matches,
            &limits,
            &mut page_bytes,
            |m| retained.overflow.contains(&(m.partition, m.offset)),
            |m| matches_full(&query, m, &retained),
        );
        scanned += consumed.len() as u64;
        if stop != ScanStop::Exhausted {
            // Page full or out of time mid-chunk: resume right after the last message looked at.
            let resumed = resume_after(&cursor, &consumed, backward);
            let more = partitions.iter().any(|p| remaining(resumed[&p.id], p.marks, backward) > 0);
            return Ok(BrowsePage { messages: matches, total, next: more.then_some(resumed), scanned: Some(scanned) });
        }
        let Some(next) = next else {
            return Ok(BrowsePage { messages: matches, total, next: None, scanned: Some(scanned) });
        };
        // Out of budget, or no progress (so it can never spin): hand back what we have.
        let stalled = consumed.is_empty() && next == cursor;
        cursor = next;
        if stalled || scanned >= SEARCH_SCAN_BUDGET || Instant::now() >= deadline {
            return Ok(BrowsePage { messages: matches, total, next: Some(cursor), scanned: Some(scanned) });
        }
    }
}

#[derive(Debug, PartialEq)]
enum ScanStop {
    Exhausted,
    PageFull,
    OutOfTime,
    /// The next message's whole payload isn't held (see `Retained`).
    Deferred,
}

struct ScanLimits {
    size: usize,
    deadline: Instant,
    /// Displayed bytes the hits of a whole page may add up to.
    byte_cap: usize,
}

/// Runs `matches` over `raw` in order, collecting hits until the page holds `size` or its
/// hits add up to `byte_cap`. Checks the deadline after every message, since one evaluation
/// can be slow, and stops before a message `defer` flags. At least one message is always
/// looked at so a search can't stall. Returns the `(partition, offset)` of every message looked
/// at; a hit is never dropped, the page just ends and its cursor resumes after them.
fn scan_chunk(
    raw: Vec<Message>,
    found: &mut Vec<Message>,
    limits: &ScanLimits,
    page_bytes: &mut usize,
    defer: impl Fn(&Message) -> bool,
    matches: impl Fn(&Message) -> bool,
) -> (Vec<(i32, i64)>, ScanStop) {
    let mut consumed = Vec::with_capacity(raw.len());
    for message in raw {
        if !consumed.is_empty() && defer(&message) {
            return (consumed, ScanStop::Deferred);
        }
        consumed.push((message.partition, message.offset));
        if matches(&message) {
            *page_bytes += displayed_bytes(&message);
            found.push(message);
            if found.len() == limits.size || *page_bytes >= limits.byte_cap {
                return (consumed, ScanStop::PageFull);
            }
        }
        if Instant::now() >= limits.deadline {
            return (consumed, ScanStop::OutOfTime);
        }
    }
    (consumed, ScanStop::Exhausted)
}

/// How many messages a search reads at a time.
const SEARCH_CHUNK: usize = 500;
/// Most messages one page of search results reads before handing back what it found.
const SEARCH_SCAN_BUDGET: u64 = 50_000;
/// …or how long it may take, so the UI stays responsive on slow clusters.
const SEARCH_TIME_BUDGET: Duration = Duration::from_secs(5);

/// Most messages one export reads.
pub const MAX_EXPORT: usize = 100_000;

/// Exports messages to `path`, returning how many were written.
///
/// Writes to `<path>.part` first and renames it at the end, so a failed export
/// never leaves a half-written file under the chosen name.
pub fn export_to_file(clients: &KafkaClients, request: &ExportRequest, path: &Path) -> Result<usize> {
    let mut part = path.as_os_str().to_owned();
    part.push(".part");
    let part = Path::new(&part);
    let written = File::create(part).map_err(Error::from).and_then(|file| {
        let mut out = BufWriter::new(file);
        let count = export(clients, request, &mut out)?;
        out.into_inner().map_err(|e| e.into_error())?.sync_all()?;
        Ok(count)
    });
    match written {
        Ok(count) => {
            std::fs::rename(part, path)?;
            Ok(count)
        }
        Err(e) => {
            let _ = std::fs::remove_file(part);
            Err(e)
        }
    }
}

/// Writes the messages `request` selects to `out`, one page at a time.
pub fn export(clients: &KafkaClients, request: &ExportRequest, out: impl Write) -> Result<usize> {
    let consumer = browsing_consumer(clients)?;
    let mut writer = ExportWriter::new(out, request.format, request.topic())?;
    match &request.source {
        ExportSource::Range { browse, limit } => {
            let mut left = (*limit).clamp(1, MAX_EXPORT);
            let mut cursor = browse.cursor.clone();
            while left > 0 {
                let page_request = BrowseRequest { page_size: left.min(EXPORT_PAGE_SIZE), cursor, ..browse.clone() };
                let page = browse_with(&consumer, &page_request, Mode::Export)?;
                for message in page.messages.iter().take(left) {
                    writer.write(message)?;
                }
                left -= page.messages.len().min(left);
                // Stop at the end, or if a page made no progress (so it can never spin).
                match page.next {
                    Some(next) if !page.messages.is_empty() || page_request.cursor.as_ref() != Some(&next) => {
                        cursor = Some(next)
                    }
                    _ => break,
                }
            }
        }
        ExportSource::Messages { topic, messages } => {
            if messages.is_empty() {
                return Err(Error::msg("No messages to export"));
            }
            let mut refs: Vec<(i32, i64)> = messages.iter().map(|m| (m.partition, m.offset)).collect();
            refs.sort_unstable();
            refs.dedup();
            for (partition, offset) in refs {
                writer.write(&fetch_one(&consumer, topic, partition, offset, |m| {
                    to_message(m, &mut Budget::unlimited(), Mode::Export)
                })?)?;
            }
        }
    }
    writer.finish()
}

/// Most messages one chart reads.
pub const MAX_CHART_MESSAGES: usize = 500_000;
/// How many messages a chart reads at a time. Each is aggregated and dropped, so only one chunk is held.
const CHART_CHUNK: usize = 500;
/// How long one chart may read; it then draws what it has and says so.
const CHART_TIME_BUDGET: Duration = Duration::from_secs(20);

/// Reads a range of messages and aggregates the ones the filter keeps into chart rows.
///
/// Payloads are read whole (a cut value would no longer parse as JSON).
pub fn chart(clients: &KafkaClients, request: &ChartRequest) -> Result<ChartData> {
    // Parse first: a typo should fail fast, before any reading.
    let query = query::optional(request.query.as_deref())?;
    let mut chart = Chart::new(&request.spec)?;
    let range = BrowseRequest {
        topic: request.topic.clone(),
        partition: request.partition,
        from: request.from,
        value: request.value,
        page_size: CHART_CHUNK,
        cursor: None,
        query: None,
    };
    let limit = request.limit.clamp(1, MAX_CHART_MESSAGES);
    let deadline = Instant::now() + CHART_TIME_BUDGET;
    let (scanned, stop) = scan_range(&browsing_consumer(clients)?, &range, limit, deadline, |message| {
        if query.as_ref().is_none_or(|q| q.matches(message)) {
            chart.add(message);
        }
    })?;
    Ok(ChartData {
        rows: chart.rows(),
        scanned,
        matched: chart.matched(),
        missing: chart.missing().to_vec(),
        stop,
        approximate: chart.approximate(),
    })
}

/// How often a live tail hands new messages to the UI, and the most it sends at once.
const TAIL_FLUSH_EVERY: Duration = Duration::from_millis(250);
const TAIL_MAX_BATCH: usize = 500;

/// Streams messages as they arrive, starting from the end of each partition.
///
/// Calls `emit` with small batches until `cancel` fires or `emit` returns false
/// (the UI went away). Like `browse`, it never joins or commits for a real group.
pub fn tail(
    clients: &KafkaClients,
    request: &TailRequest,
    cancel: &CancelToken,
    mut emit: impl FnMut(Vec<Message>) -> bool,
) -> Result<()> {
    let query = query::optional(request.query.as_deref())?;
    let consumer = browsing_consumer(clients)?;
    let mut assignment = TopicPartitionList::new();
    for id in partition_ids(&consumer, &request.topic)? {
        if request.partition.is_none_or(|wanted| wanted == id) {
            assignment.add_partition_offset(&request.topic, id, Offset::End)?;
        }
    }
    if assignment.count() == 0 {
        return Err(Error::msg("No matching partitions"));
    }
    consumer.assign(&assignment)?;

    let mut batch = Vec::new();
    let mut budget = Budget::new(PAGE_BYTE_BUDGET);
    let mut last_flush = Instant::now();
    while !cancel.is_cancelled() {
        match consumer.poll(Duration::from_millis(100)) {
            None | Some(Err(KafkaError::PartitionEOF(_))) => {}
            Some(Err(e)) => return Err(explain(&consumer, e).into()),
            Some(Ok(m)) => {
                // Filter on the whole payload; only a kept message is cut to the batch budget.
                let mut message = to_message(&m, &mut budget, Mode::Tail);
                if query.as_ref().is_none_or(|q| q.matches(&message)) {
                    for payload in message.key.iter_mut().chain(message.value.iter_mut()) {
                        shrink(payload, &mut budget);
                    }
                    batch.push(message);
                }
            }
        }
        let due = last_flush.elapsed() >= TAIL_FLUSH_EVERY || batch.len() >= TAIL_MAX_BATCH;
        if due && !batch.is_empty() {
            if !emit(std::mem::take(&mut batch)) {
                break;
            }
            last_flush = Instant::now();
            budget = Budget::new(PAGE_BYTE_BUDGET);
        }
    }
    Ok(())
}

pub async fn produce(clients: &KafkaClients, request: &ProduceRequest) -> Result<Delivered> {
    ensure_writable(&request.topic)?;
    let headers = request
        .headers
        .iter()
        .fold(OwnedHeaders::new(), |hs, h| hs.insert(Header { key: &h.key, value: Some(h.value.as_bytes()) }));

    let mut record: FutureRecord<'_, str, str> = FutureRecord::to(&request.topic).headers(headers);
    if let Some(key) = request.key.as_deref().filter(|k| !k.is_empty()) {
        record = record.key(key);
    }
    if let Some(value) = request.value.as_deref() {
        record = record.payload(value);
    }
    if let Some(partition) = request.partition {
        record = record.partition(partition);
    }

    let delivery = clients.producer.send(record, TIMEOUT).await.map_err(|(e, _)| Error::from(e))?;
    Ok(Delivered { partition: delivery.partition, offset: delivery.offset })
}

/// Copies messages to `target_topic`, keeping their keys, values and headers as raw bytes.
/// The originals are never touched: a Kafka log is append-only, so KUI only adds copies,
/// appended as new messages stamped "now" like any other.
///
/// Every message is read before any is written, so a missing one fails the whole copy
/// instead of leaving it half done. They are sent one at a time to keep their order.
pub async fn copy(clients: Arc<KafkaClients>, request: &CopyRequest) -> Result<Vec<Delivered>> {
    ensure_writable(&request.target_topic)?;
    if request.messages.is_empty() {
        return Err(Error::msg("No messages to copy"));
    }
    let topic = request.topic.clone();
    let refs: Vec<(i32, i64)> = request.messages.iter().map(|m| (m.partition, m.offset)).collect();
    let reader = clients.clone();
    let originals: Vec<OwnedMessage> = run_blocking(move || {
        let consumer = browsing_consumer(&reader)?;
        refs.into_iter()
            .map(|(partition, offset)| Ok(fetch_one(&consumer, &topic, partition, offset, |m| m.detach())?))
            .collect()
    })
    .await?;

    let mut delivered = Vec::with_capacity(originals.len());
    for original in &originals {
        let delivery = clients
            .producer
            .send(copy_record(original, &request.target_topic, request.target_partition), TIMEOUT)
            .await
            .map_err(|(e, _)| Error::from(e))?;
        delivered.push(Delivered { partition: delivery.partition, offset: delivery.offset });
    }
    Ok(delivered)
}

fn copy_record<'a>(
    original: &'a OwnedMessage,
    target_topic: &'a str,
    target_partition: Option<i32>,
) -> FutureRecord<'a, [u8], [u8]> {
    let mut record: FutureRecord<'_, [u8], [u8]> = FutureRecord::to(target_topic);
    if let Some(key) = original.key() {
        record = record.key(key);
    }
    if let Some(value) = original.payload() {
        record = record.payload(value);
    }
    if let Some(headers) = original.headers() {
        record = record.headers(headers.clone());
    }
    if let Some(partition) = target_partition {
        record = record.partition(partition);
    }
    record
}

#[cfg(test)]
mod tests {
    use super::super::model::{MessageHeader, Payload};
    use super::*;

    fn far() -> Instant {
        Instant::now() + Duration::from_secs(60)
    }

    fn limits(size: usize, deadline: Instant) -> ScanLimits {
        ScanLimits { size, deadline, byte_cap: usize::MAX }
    }

    fn message_with_value(offset: i64, len: usize) -> Message {
        let mut m = message(offset);
        m.value = Some(Payload { text: "x".repeat(len), encoding: "utf8", size: len, truncated: false });
        m
    }

    #[test]
    fn a_chunk_ends_before_a_message_whose_whole_payload_is_not_held() {
        let raw: Vec<Message> = (0..5).map(message).collect();
        let (consumed, stop) =
            scan_chunk(raw, &mut Vec::new(), &limits(10, far()), &mut 0, |m| m.offset == 3, |_| false);
        assert_eq!((consumed.len(), stop), (3, ScanStop::Deferred));
    }

    #[test]
    fn a_deferred_first_message_is_still_scanned_so_the_search_cannot_stall() {
        let raw: Vec<Message> = (0..5).map(message).collect();
        let (consumed, stop) =
            scan_chunk(raw, &mut Vec::new(), &limits(10, far()), &mut 0, |m| m.offset == 0, |_| false);
        assert_eq!((consumed[0], consumed.len(), stop), ((0, 0), 5, ScanStop::Exhausted));
    }

    #[test]
    fn headers_count_toward_a_hits_displayed_bytes() {
        let mut m = message_with_value(0, 100);
        m.headers = vec![MessageHeader { key: "k".repeat(10), value: Some("v".repeat(40)) }];
        assert_eq!(displayed_bytes(&m), 150);
        let limits = ScanLimits { size: 1000, deadline: far(), byte_cap: 120 };
        let (consumed, stop) = scan_chunk(vec![m, message(1)], &mut Vec::new(), &limits, &mut 0, |_| false, |_| true);
        assert_eq!((consumed.len(), stop), (1, ScanStop::PageFull));
    }

    #[test]
    fn a_page_ends_at_its_byte_cap_keeping_every_hit() {
        let raw: Vec<Message> = (0..10).map(|i| message_with_value(i, 100)).collect();
        let mut found = Vec::new();
        let limits = ScanLimits { size: 1000, deadline: far(), byte_cap: 250 };
        let mut page_bytes = 0;
        let (consumed, stop) = scan_chunk(raw, &mut found, &limits, &mut page_bytes, |_| false, |_| true);
        assert_eq!((consumed.len(), found.len(), stop), (3, 3, ScanStop::PageFull));
        assert_eq!(page_bytes, 300);
    }

    #[test]
    fn the_byte_cap_carries_over_between_chunks() {
        let limits = ScanLimits { size: 1000, deadline: far(), byte_cap: 250 };
        let mut page_bytes = 200;
        let raw = vec![message_with_value(0, 100), message_with_value(1, 100)];
        let (consumed, stop) = scan_chunk(raw, &mut Vec::new(), &limits, &mut page_bytes, |_| false, |_| true);
        assert_eq!((consumed.len(), stop), (1, ScanStop::PageFull));
    }

    fn message(offset: i64) -> Message {
        Message { partition: 0, offset, timestamp: None, key: None, value: None, headers: Vec::new() }
    }

    #[test]
    fn search_deadline_is_checked_per_message_not_per_chunk() {
        let raw: Vec<Message> = (0..SEARCH_CHUNK as i64).map(message).collect();
        let mut found = Vec::new();
        let deadline = Instant::now() + Duration::from_millis(50);
        let slow = |_: &Message| {
            std::thread::sleep(Duration::from_millis(20));
            false
        };
        let (consumed, stop) = scan_chunk(raw, &mut found, &limits(10, deadline), &mut 0, |_| false, slow);
        assert_eq!(stop, ScanStop::OutOfTime);
        assert!(consumed.len() < 10, "scanned {} of a 500-message chunk", consumed.len());
        assert_eq!(consumed[0], (0, 0));
    }

    #[test]
    fn an_expired_deadline_still_looks_at_one_message() {
        let raw: Vec<Message> = (0..5).map(message).collect();
        let (consumed, stop) =
            scan_chunk(raw, &mut Vec::new(), &limits(10, Instant::now()), &mut 0, |_| false, |_| false);
        assert_eq!((consumed.len(), stop), (1, ScanStop::OutOfTime));
    }

    #[test]
    fn a_full_page_stops_at_the_last_hit() {
        let raw: Vec<Message> = (0..5).map(message).collect();
        let mut found = Vec::new();
        let (consumed, stop) = scan_chunk(raw, &mut found, &limits(2, far()), &mut 0, |_| false, |m| m.offset % 2 == 0);
        assert_eq!((consumed.len(), found.len(), stop), (3, 2, ScanStop::PageFull));
    }
}
