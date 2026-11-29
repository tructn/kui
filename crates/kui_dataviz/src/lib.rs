//! Turns messages into chart rows: groups them by up to two dimensions (the x axis and a
//! series) and aggregates measures in each group.
//!
//! Messages come in through `kui_mql::Record`, so this crate knows nothing about Kafka
//! clients or the app shell; which messages are read, and when to stop, is the caller's job.

mod chart;

use std::fmt;

use serde::{Deserialize, Serialize};

pub use chart::Chart;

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

/// What to draw, independent of where the messages come from.
#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ChartSpec {
    /// Empty puts every message in one group; several make one group per combination of values.
    pub x: Vec<Dimension>,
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
    /// One value per x field, in the order the fields were given.
    Combo {
        parts: Vec<GroupKey>,
    },
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ChartRow {
    pub x: Option<GroupKey>,
    pub series: Option<GroupKey>,
    /// One per measure; `None` when no message in the group had a number for it.
    pub values: Vec<Option<f64>>,
}

/// Why a `ChartSpec` can't be drawn, worded for the user.
#[derive(Debug, PartialEq)]
pub struct SpecError(String);

impl fmt::Display for SpecError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

impl std::error::Error for SpecError {}
