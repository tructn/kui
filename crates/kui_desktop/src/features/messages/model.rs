use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

#[derive(Debug, Deserialize, Clone, Copy, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum StartFrom {
    /// From the end of each partition, newest first.
    Latest,
    /// From the beginning of each partition.
    Earliest,
    /// From a specific offset (`BrowseRequest::value`).
    Offset,
    /// From the first message at/after an epoch-millis timestamp (`BrowseRequest::value`).
    Timestamp,
}

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct BrowseRequest {
    pub topic: String,
    /// `None` means all partitions.
    pub partition: Option<i32>,
    pub from: StartFrom,
    pub value: Option<i64>,
    pub page_size: usize,
    /// Where to continue: `BrowsePage::next` of the previous page. `None` reads the first page.
    #[serde(default)]
    pub cursor: Option<BTreeMap<i32, i64>>,
    /// Filter (see `query`); blank or `None` returns every message.
    #[serde(default)]
    pub query: Option<String>,
}

/// One page of a topic, newest first for `StartFrom::Latest`, otherwise oldest first.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowsePage {
    pub messages: Vec<Message>,
    /// Offsets from the start position to the end of the topic in the reading
    /// direction. Compacted topics have gaps, so it can overcount.
    pub total: i64,
    /// Cursor for the following page, or `None` on the last one.
    pub next: Option<BTreeMap<i32, i64>>,
    /// With a query: how many messages were read to find this page's matches.
    /// A page can come back short (or empty) when the search budget ran out
    /// before the topic did; `next` then continues the search.
    pub scanned: Option<u64>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TailRequest {
    pub topic: String,
    /// `None` means all partitions.
    pub partition: Option<i32>,
    /// Only stream messages matching this filter.
    #[serde(default)]
    pub query: Option<String>,
}

/// Message bytes rendered for display.
#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Payload {
    pub text: String,
    /// `utf8` when the bytes were valid UTF-8, otherwise `hex`.
    pub encoding: &'static str,
    pub size: usize,
    /// `text` is a prefix of the payload: the page's byte budget ran out. `size` is still the full length.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub truncated: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MessageHeader {
    pub key: String,
    pub value: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Message {
    pub partition: i32,
    pub offset: i64,
    /// Epoch millis.
    pub timestamp: Option<i64>,
    pub key: Option<Payload>,
    pub value: Option<Payload>,
    pub headers: Vec<MessageHeader>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProduceRequest {
    pub topic: String,
    /// `None` lets the partitioner decide (by key hash).
    pub partition: Option<i32>,
    pub key: Option<String>,
    pub value: Option<String>,
    #[serde(default)]
    pub headers: Vec<ProduceHeader>,
}

#[derive(Deserialize)]
pub struct ProduceHeader {
    pub key: String,
    pub value: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Delivered {
    pub partition: i32,
    pub offset: i64,
}

/// Re-produces existing messages, byte for byte, to a topic (the same one = duplicate).
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CopyRequest {
    pub topic: String,
    /// Copied in this order.
    pub messages: Vec<MessageRef>,
    pub target_topic: String,
    /// `None` lets the partitioner decide (by key hash).
    pub target_partition: Option<i32>,
}

/// Where one message sits in its topic.
#[derive(Deserialize)]
pub struct MessageRef {
    pub partition: i32,
    pub offset: i64,
}

#[derive(Debug, Deserialize, Clone, Copy, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum ExportFormat {
    /// One JSON array.
    Json,
    /// One JSON object per line.
    Ndjson,
    Csv,
}

impl ExportFormat {
    pub fn extension(self) -> &'static str {
        match self {
            ExportFormat::Json => "json",
            ExportFormat::Ndjson => "ndjson",
            ExportFormat::Csv => "csv",
        }
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", tag = "kind")]
pub enum ExportSource {
    /// Messages in browse order, starting at `browse` (its cursor included),
    /// until `limit` are read or the topic ends.
    Range { browse: BrowseRequest, limit: usize },
    /// Specific messages, e.g. the rows checked in the table.
    Messages { topic: String, messages: Vec<MessageRef> },
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportRequest {
    pub source: ExportSource,
    pub format: ExportFormat,
}

impl ExportRequest {
    pub fn topic(&self) -> &str {
        match &self.source {
            ExportSource::Range { browse, .. } => &browse.topic,
            ExportSource::Messages { topic, .. } => topic,
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Exported {
    pub path: String,
    pub count: usize,
}

/// How a chart combines the values of a field within one group.
#[derive(Debug, Deserialize, Clone, Copy, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum Aggregate {
    /// Messages in the group, or with a field: the values it has (`[*]` counts each element).
    Count,
    Sum,
    Avg,
    Min,
    Max,
    Median,
    /// Different values the field has in the group; it needs a field but not a number.
    Distinct,
}

/// Groups times into calendar periods, in UTC (the zone the UI shows times in).
#[derive(Debug, Deserialize, Clone, Copy, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum TimeBucket {
    Minute,
    Hour,
    Day,
    /// Weeks start on Monday.
    Week,
    Month,
}

/// What a chart axis or series groups by: a field's value, or its time period with a `bucket`.
#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Dimension {
    pub field: String,
    pub bucket: Option<TimeBucket>,
}

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Measure {
    /// `None` only for `Count`: messages in the group.
    pub field: Option<String>,
    pub aggregate: Aggregate,
}

/// Aggregates the messages of a range into chart rows.
#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ChartRequest {
    pub topic: String,
    /// `None` means all partitions.
    pub partition: Option<i32>,
    pub from: StartFrom,
    pub value: Option<i64>,
    /// Most messages to read (before the filter).
    pub limit: usize,
    #[serde(default)]
    pub query: Option<String>,
    /// `None` puts every message in one group.
    pub x: Option<Dimension>,
    /// Splits each x group, e.g. one bar segment or line per country.
    pub series: Option<Dimension>,
    pub measures: Vec<Measure>,
    /// Most x groups shown (the rest are merged into `Other`); time axes keep every period.
    pub top: usize,
}

/// One value a chart groups by.
#[derive(Debug, Serialize, Clone, PartialEq, Eq, Hash, PartialOrd, Ord)]
#[serde(rename_all = "camelCase", tag = "kind")]
pub enum GroupKey {
    Text {
        text: String,
    },
    /// Start of a time period, epoch millis.
    Time {
        ms: i64,
    },
    /// The message has no value here (or, for a time bucket, none that reads as a time).
    Missing,
    /// Groups beyond the top ones, merged.
    Other,
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ChartRow {
    pub x: Option<GroupKey>,
    pub series: Option<GroupKey>,
    /// One per measure; `None` when no message in the group had a number for it.
    pub values: Vec<Option<f64>>,
}

/// Why reading stopped.
#[derive(Debug, Serialize, Clone, Copy, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum ChartStop {
    /// The range was read to its end.
    End,
    /// `ChartRequest::limit` messages were read.
    Limit,
    /// The time budget ran out first.
    Time,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChartData {
    pub rows: Vec<ChartRow>,
    /// Messages read.
    pub scanned: u64,
    /// Of those, the ones the filter kept.
    pub matched: u64,
    /// Per measure: kept messages with no number for it (missing field, text, null).
    pub missing: Vec<u64>,
    pub stop: ChartStop,
    /// A median or distinct count ran past its memory budget, so it may be a little off.
    pub approximate: bool,
}

#[derive(Debug, Deserialize, Clone, Copy, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum ChartExportFormat {
    Csv,
    /// `ChartExport::data` is the image, base64 encoded.
    Png,
}

/// A chart drawn by the UI, to be saved to a file the user picks.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChartExport {
    /// Suggested file name, without extension.
    pub name: String,
    pub format: ChartExportFormat,
    pub data: String,
}
