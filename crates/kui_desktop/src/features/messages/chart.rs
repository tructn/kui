//! Turns messages into chart rows: groups them by up to two dimensions (the x axis and a
//! series) and aggregates measures in each group. Messages come in through
//! `kui_mql::Record`, so this is tested without Kafka.
//!
//! Every message is added as it is read and then dropped; only the groups are kept, and
//! their number is capped, so a topic of unique ids can't exhaust memory.

use std::collections::hash_map::{DefaultHasher, Entry};
use std::collections::{HashMap, HashSet};
use std::hash::{Hash, Hasher};

use chrono::{DateTime, Datelike, Days, NaiveTime, Utc};
use kui_mql::{Field, Record};
use serde_json::Value;

use super::model::{Aggregate, ChartRequest, ChartRow, Dimension, GroupKey, Measure, TimeBucket};
use crate::error::{Error, Result};

/// Distinct (x, series) groups tracked. Values first seen after that go to `Other`.
const MAX_GROUPS: usize = 20_000;
/// Keys one message adds to an axis (each element of `[*]` is one).
const MAX_KEYS_PER_MESSAGE: usize = 100;
/// Characters of a text value kept as its group's name.
const MAX_KEY_CHARS: usize = 200;
pub const MAX_TOP: usize = 100;
/// Series kept per chart; past this many lines or stacks can't be told apart.
const MAX_SERIES: usize = 10;
const MAX_MEASURES: usize = 8;

/// An x axis or series: what each message is grouped by.
struct Axis {
    field: Field,
    bucket: Option<TimeBucket>,
}

impl Axis {
    fn parse(dimension: &Dimension) -> Result<Axis> {
        Ok(Axis { field: parse_field(&dimension.field)?, bucket: dimension.bucket })
    }

    /// The groups `record` belongs to: one per distinct value, or `Missing` when it has none.
    fn keys<R: Record + ?Sized>(&self, record: &R) -> Vec<GroupKey> {
        let mut keys: Vec<GroupKey> = self.field.values(record).iter().filter_map(|v| self.key(v)).collect();
        keys.sort_unstable();
        keys.dedup();
        keys.truncate(MAX_KEYS_PER_MESSAGE);
        if keys.is_empty() {
            keys.push(GroupKey::Missing);
        }
        keys
    }

    fn key(&self, value: &Value) -> Option<GroupKey> {
        match self.bucket {
            Some(bucket) => time_ms(value).and_then(|ms| bucket_start(ms, bucket)).map(|ms| GroupKey::Time { ms }),
            None if value.is_null() => None,
            None => Some(GroupKey::Text { text: text_key(value) }),
        }
    }
}

struct MeasureSpec {
    field: Option<Field>,
    aggregate: Aggregate,
}

impl MeasureSpec {
    fn parse(measure: &Measure) -> Result<MeasureSpec> {
        let field = measure.field.as_deref().map(parse_field).transpose()?;
        if field.is_none() && measure.aggregate != Aggregate::Count {
            return Err(Error::msg(format!("{:?} needs a field", measure.aggregate)));
        }
        Ok(MeasureSpec { field, aggregate: measure.aggregate })
    }

    /// What `record` adds to its groups; empty when it has nothing for this measure.
    fn samples<R: Record + ?Sized>(&self, record: &R) -> Samples {
        let Some(field) = &self.field else { return Samples::Numbers(vec![1.0]) };
        let values = field.values(record);
        match self.aggregate {
            Aggregate::Count => Samples::Numbers(vec![values.iter().filter(|v| !v.is_null()).count() as f64]),
            Aggregate::Distinct => {
                Samples::Keys(values.iter().filter(|v| !v.is_null()).map(|v| hash_of(&text_of(v))).collect())
            }
            _ => Samples::Numbers(values.iter().filter_map(number).collect()),
        }
    }
}

enum Samples {
    Numbers(Vec<f64>),
    /// Hashes of the values, for counting different ones without keeping them.
    Keys(Vec<u64>),
}

impl Samples {
    fn is_empty(&self) -> bool {
        match self {
            Samples::Numbers(v) => v.is_empty(),
            Samples::Keys(v) => v.is_empty(),
        }
    }
}

/// How many values medians and distinct counts may keep, across the whole chart. A topic of
/// unique ids would otherwise grow without limit; past it they are approximate.
const MAX_TRACKED_VALUES: usize = 1_000_000;

struct Budget {
    left: usize,
    exceeded: bool,
}

impl Budget {
    fn take(&mut self) -> bool {
        if self.left == 0 {
            self.exceeded = true;
            return false;
        }
        self.left -= 1;
        true
    }
}

#[derive(Clone)]
struct Acc {
    n: u64,
    sum: f64,
    min: f64,
    max: f64,
    /// Only filled for `Distinct`.
    distinct: HashSet<u64>,
    /// Only filled for `Median`.
    numbers: Vec<f64>,
}

impl Default for Acc {
    fn default() -> Acc {
        Acc {
            n: 0,
            sum: 0.0,
            min: f64::INFINITY,
            max: f64::NEG_INFINITY,
            distinct: HashSet::new(),
            numbers: Vec::new(),
        }
    }
}

impl Acc {
    fn add(&mut self, aggregate: Aggregate, samples: &Samples, budget: &mut Budget) {
        match samples {
            Samples::Numbers(values) => {
                for &v in values {
                    self.n += 1;
                    self.sum += v;
                    self.min = self.min.min(v);
                    self.max = self.max.max(v);
                    if aggregate == Aggregate::Median && budget.take() {
                        self.numbers.push(v);
                    }
                }
            }
            Samples::Keys(keys) => {
                for key in keys {
                    if !self.distinct.contains(key) && budget.take() {
                        self.distinct.insert(*key);
                    }
                }
            }
        }
    }

    fn merge(&mut self, other: &Acc) {
        self.n += other.n;
        self.sum += other.sum;
        self.min = self.min.min(other.min);
        self.max = self.max.max(other.max);
        self.distinct.extend(&other.distinct);
        self.numbers.extend_from_slice(&other.numbers);
    }

    fn result(&self, aggregate: Aggregate) -> Option<f64> {
        match aggregate {
            Aggregate::Count => Some(self.sum),
            Aggregate::Distinct => Some(self.distinct.len() as f64),
            _ if self.n == 0 => None,
            Aggregate::Sum => Some(self.sum),
            Aggregate::Avg => Some(self.sum / self.n as f64),
            Aggregate::Min => Some(self.min),
            Aggregate::Max => Some(self.max),
            Aggregate::Median => median(&self.numbers),
        }
    }
}

fn median(numbers: &[f64]) -> Option<f64> {
    if numbers.is_empty() {
        return None;
    }
    let mut sorted = numbers.to_vec();
    sorted.sort_unstable_by(f64::total_cmp);
    let mid = sorted.len() / 2;
    Some(if sorted.len() % 2 == 1 { sorted[mid] } else { (sorted[mid - 1] + sorted[mid]) / 2.0 })
}

fn hash_of(text: &str) -> u64 {
    let mut hasher = DefaultHasher::new();
    text.hash(&mut hasher);
    hasher.finish()
}

/// (x, series); `None` where the chart has no such axis.
type GroupId = (Option<GroupKey>, Option<GroupKey>);

pub struct Chart {
    x: Option<Axis>,
    series: Option<Axis>,
    measures: Vec<MeasureSpec>,
    groups: HashMap<GroupId, Vec<Acc>>,
    matched: u64,
    missing: Vec<u64>,
    budget: Budget,
}

impl Chart {
    pub fn new(request: &ChartRequest) -> Result<Chart> {
        if request.measures.is_empty() {
            return Err(Error::msg("Add a measure to chart"));
        }
        if request.measures.len() > MAX_MEASURES {
            return Err(Error::msg(format!("A chart shows at most {MAX_MEASURES} measures")));
        }
        Ok(Chart {
            x: request.x.as_ref().map(Axis::parse).transpose()?,
            series: request.series.as_ref().map(Axis::parse).transpose()?,
            measures: request.measures.iter().map(MeasureSpec::parse).collect::<Result<_>>()?,
            groups: HashMap::new(),
            matched: 0,
            missing: vec![0; request.measures.len()],
            budget: Budget { left: MAX_TRACKED_VALUES, exceeded: false },
        })
    }

    pub fn add<R: Record + ?Sized>(&mut self, record: &R) {
        self.matched += 1;
        let samples: Vec<Samples> = self.measures.iter().map(|m| m.samples(record)).collect();
        for (missing, s) in self.missing.iter_mut().zip(&samples) {
            if s.is_empty() {
                *missing += 1;
            }
        }
        let xs = axis_keys(self.x.as_ref(), record);
        let series = axis_keys(self.series.as_ref(), record);
        for x in &xs {
            for s in &series {
                let id = (x.clone(), s.clone());
                let full = self.groups.len() >= MAX_GROUPS && !self.groups.contains_key(&id);
                let id =
                    if full { (x.as_ref().map(|_| GroupKey::Other), s.as_ref().map(|_| GroupKey::Other)) } else { id };
                let accs = self.groups.entry(id).or_insert_with(|| vec![Acc::default(); samples.len()]);
                for ((acc, spec), s) in accs.iter_mut().zip(&self.measures).zip(&samples) {
                    acc.add(spec.aggregate, s, &mut self.budget);
                }
            }
        }
    }

    pub fn matched(&self) -> u64 {
        self.matched
    }

    /// Whether a median or distinct count stopped tracking values at the budget.
    pub fn approximate(&self) -> bool {
        self.budget.exceeded
    }

    pub fn missing(&self) -> &[u64] {
        &self.missing
    }

    /// The rows to draw. Categories are ordered by the first measure, largest first, with
    /// the ones past `top` (or `MAX_SERIES` for series) merged into `Other`; the periods of
    /// a time axis are all kept, in time order.
    pub fn rows(&self, top: usize) -> Vec<ChartRow> {
        let first = self.measures[0].aggregate;
        let mut groups = self.groups.clone();
        let categorical = |axis: &Option<Axis>| axis.as_ref().is_some_and(|a| a.bucket.is_none());
        if categorical(&self.series) {
            groups = fold_rare(groups, Part::Series, MAX_SERIES, first);
        }
        if categorical(&self.x) {
            groups = fold_rare(groups, Part::X, top.clamp(1, MAX_TOP), first);
        }
        let x_order = order(&groups, Part::X, first, !categorical(&self.x));
        let series_order = order(&groups, Part::Series, first, !categorical(&self.series));

        let mut rows: Vec<(Option<usize>, Option<usize>, ChartRow)> = groups
            .into_iter()
            .map(|((x, series), accs)| {
                let values = accs.iter().zip(&self.measures).map(|(acc, m)| acc.result(m.aggregate)).collect();
                let rank = (x.as_ref().map(|k| x_order[k]), series.as_ref().map(|k| series_order[k]));
                (rank.0, rank.1, ChartRow { x, series, values })
            })
            .collect();
        rows.sort_by_key(|(x, s, _)| (*x, *s));
        rows.into_iter().map(|(_, _, row)| row).collect()
    }
}

fn axis_keys<R: Record + ?Sized>(axis: Option<&Axis>, record: &R) -> Vec<Option<GroupKey>> {
    match axis {
        Some(axis) => axis.keys(record).into_iter().map(Some).collect(),
        None => vec![None],
    }
}

#[derive(Clone, Copy)]
enum Part {
    X,
    Series,
}

impl Part {
    fn of(self, id: &GroupId) -> Option<&GroupKey> {
        match self {
            Part::X => id.0.as_ref(),
            Part::Series => id.1.as_ref(),
        }
    }

    fn set(self, id: &mut GroupId, key: GroupKey) {
        match self {
            Part::X => id.0 = Some(key),
            Part::Series => id.1 = Some(key),
        }
    }
}

/// Position of every value of one axis: in time (or text) order when `chronological`, otherwise
/// largest first by the first measure. `Missing` and `Other` always come last.
fn order(
    groups: &HashMap<GroupId, Vec<Acc>>,
    part: Part,
    first: Aggregate,
    chronological: bool,
) -> HashMap<GroupKey, usize> {
    let mut totals: HashMap<&GroupKey, Acc> = HashMap::new();
    for (id, accs) in groups {
        if let Some(key) = part.of(id) {
            totals.entry(key).or_default().merge(&accs[0]);
        }
    }
    let special = |k: &GroupKey| matches!(k, GroupKey::Missing | GroupKey::Other);
    let size = |acc: &Acc| acc.result(first).unwrap_or(f64::NEG_INFINITY);
    let mut keys: Vec<(&GroupKey, Acc)> = totals.into_iter().collect();
    keys.sort_by(|(a, x), (b, y)| {
        let by_size = if chronological { std::cmp::Ordering::Equal } else { size(y).total_cmp(&size(x)) };
        special(a).cmp(&special(b)).then(by_size).then_with(|| a.cmp(b))
    });
    keys.into_iter().enumerate().map(|(i, (key, _))| (key.clone(), i)).collect()
}

/// Merges the groups of all but the `keep` largest text values of one axis into `Other`.
fn fold_rare(
    groups: HashMap<GroupId, Vec<Acc>>,
    part: Part,
    keep: usize,
    first: Aggregate,
) -> HashMap<GroupId, Vec<Acc>> {
    let ranks = order(&groups, part, first, false);
    let mut folded: HashMap<GroupId, Vec<Acc>> = HashMap::with_capacity(groups.len().min(keep * MAX_SERIES + 2));
    for (mut id, accs) in groups {
        if let Some(key @ GroupKey::Text { .. }) = part.of(&id)
            && ranks[key] >= keep
        {
            part.set(&mut id, GroupKey::Other);
        }
        match folded.entry(id) {
            Entry::Occupied(mut existing) => existing.get_mut().iter_mut().zip(&accs).for_each(|(a, b)| a.merge(b)),
            Entry::Vacant(slot) => {
                slot.insert(accs);
            }
        }
    }
    folded
}

fn parse_field(input: &str) -> Result<Field> {
    Field::parse(input)
        .map_err(|e| Error::msg(format!("Invalid field '{}': {e}", input.chars().take(80).collect::<String>())))
}

/// A number, or text that is one (`"12.50"`). Infinities and NaN are skipped so one bad value can't poison a sum.
fn number(value: &Value) -> Option<f64> {
    match value {
        Value::Number(n) => n.as_f64(),
        Value::String(s) => s.trim().parse().ok(),
        _ => None,
    }
    .filter(|n: &f64| n.is_finite())
}

/// Epoch millis from a number (taken as millis) or a date written as text.
fn time_ms(value: &Value) -> Option<i64> {
    match value {
        Value::Number(n) => n.as_i64().or_else(|| n.as_f64().filter(|f| f.is_finite()).map(|f| f as i64)),
        Value::String(s) => kui_mql::parse_date(s).or_else(|| s.trim().parse().ok()),
        _ => None,
    }
}

fn bucket_start(ms: i64, bucket: TimeBucket) -> Option<i64> {
    let day = DateTime::<Utc>::from_timestamp_millis(ms)?.date_naive();
    let start = match bucket {
        TimeBucket::Minute => return Some(ms.div_euclid(60_000) * 60_000),
        TimeBucket::Hour => return Some(ms.div_euclid(3_600_000) * 3_600_000),
        TimeBucket::Day => day,
        TimeBucket::Week => day.checked_sub_days(Days::new(u64::from(day.weekday().num_days_from_monday())))?,
        TimeBucket::Month => day.with_day(1)?,
    };
    Some(start.and_time(NaiveTime::MIN).and_utc().timestamp_millis())
}

fn text_of(value: &Value) -> std::borrow::Cow<'_, str> {
    match value {
        Value::String(s) => std::borrow::Cow::Borrowed(s.as_str()),
        other => std::borrow::Cow::Owned(other.to_string()),
    }
}

fn text_key(value: &Value) -> String {
    text_of(value).chars().take(MAX_KEY_CHARS).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::features::messages::model::{Message, Payload, StartFrom};

    fn message(value: &str, timestamp: i64) -> Message {
        Message {
            partition: 0,
            offset: 0,
            timestamp: Some(timestamp),
            key: None,
            value: Some(Payload { text: value.to_string(), encoding: "utf8", size: value.len(), truncated: false }),
            headers: Vec::new(),
        }
    }

    fn dim(field: &str, bucket: Option<TimeBucket>) -> Option<Dimension> {
        Some(Dimension { field: field.to_string(), bucket })
    }

    fn measure(field: Option<&str>, aggregate: Aggregate) -> Measure {
        Measure { field: field.map(str::to_string), aggregate }
    }

    fn request(x: Option<Dimension>, series: Option<Dimension>, measures: Vec<Measure>) -> ChartRequest {
        ChartRequest {
            topic: "orders".into(),
            partition: None,
            from: StartFrom::Latest,
            value: None,
            limit: 1000,
            query: None,
            x,
            series,
            measures,
            top: 10,
        }
    }

    fn chart(request: &ChartRequest, values: &[&str]) -> Chart {
        let mut chart = Chart::new(request).unwrap();
        values.iter().for_each(|v| chart.add(&message(v, 0)));
        chart
    }

    fn text(s: &str) -> Option<GroupKey> {
        Some(GroupKey::Text { text: s.into() })
    }

    #[test]
    fn sums_a_field_per_category_largest_first() {
        let req = request(dim("value.status", None), None, vec![measure(Some("value.total"), Aggregate::Sum)]);
        let c = chart(
            &req,
            &[
                r#"{"status":"paid","total":10}"#,
                r#"{"status":"shipped","total":"25.5"}"#,
                r#"{"status":"paid","total":20}"#,
                r#"{"total":1}"#,
                r#"{"status":"paid","total":"n/a"}"#,
            ],
        );
        let rows = c.rows(10);
        let summary: Vec<_> = rows.iter().map(|r| (r.x.clone(), r.values[0])).collect();
        assert_eq!(
            summary,
            vec![(text("paid"), Some(30.0)), (text("shipped"), Some(25.5)), (Some(GroupKey::Missing), Some(1.0))]
        );
        assert_eq!(c.matched(), 5);
        assert_eq!(c.missing(), &[1]);
    }

    #[test]
    fn categories_past_top_merge_into_other() {
        let req = request(dim("value.c", None), None, vec![measure(None, Aggregate::Count)]);
        let c = chart(
            &req,
            &[
                r#"{"c":"a"}"#,
                r#"{"c":"a"}"#,
                r#"{"c":"a"}"#,
                r#"{"c":"b"}"#,
                r#"{"c":"b"}"#,
                r#"{"c":"x"}"#,
                r#"{"c":"y"}"#,
            ],
        );
        let rows = c.rows(2);
        let summary: Vec<_> = rows.iter().map(|r| (r.x.clone(), r.values[0])).collect();
        assert_eq!(summary, vec![(text("a"), Some(3.0)), (text("b"), Some(2.0)), (Some(GroupKey::Other), Some(2.0))]);
    }

    #[test]
    fn time_axes_bucket_payload_dates_in_time_order() {
        let req = request(dim("value.at", Some(TimeBucket::Day)), None, vec![measure(None, Aggregate::Count)]);
        let c = chart(
            &req,
            &[
                r#"{"at":"2026-10-02T23:59:00Z"}"#,
                r#"{"at":"2026-10-01T08:00:00Z"}"#,
                r#"{"at":"2026-10-02T00:00:00Z"}"#,
                r#"{"at":"not a date"}"#,
            ],
        );
        let day = |d: &str| Some(GroupKey::Time { ms: kui_mql::parse_date(d).unwrap() });
        let summary: Vec<_> = c.rows(1).iter().map(|r| (r.x.clone(), r.values[0])).collect();
        assert_eq!(
            summary,
            vec![(day("2026-10-01"), Some(1.0)), (day("2026-10-02"), Some(2.0)), (Some(GroupKey::Missing), Some(1.0))]
        );
    }

    #[test]
    fn buckets_start_on_their_calendar_boundary() {
        let at = kui_mql::parse_date("2026-10-08 15:42:10").unwrap(); // a Thursday
        let start = |b| bucket_start(at, b).unwrap();
        assert_eq!(start(TimeBucket::Minute), kui_mql::parse_date("2026-10-08 15:42").unwrap());
        assert_eq!(start(TimeBucket::Hour), kui_mql::parse_date("2026-10-08 15:00").unwrap());
        assert_eq!(start(TimeBucket::Day), kui_mql::parse_date("2026-10-08").unwrap());
        assert_eq!(start(TimeBucket::Week), kui_mql::parse_date("2026-10-05").unwrap());
        assert_eq!(start(TimeBucket::Month), kui_mql::parse_date("2026-10-01").unwrap());
    }

    #[test]
    fn the_kafka_timestamp_can_be_the_time_axis() {
        let req = request(dim("timestamp", Some(TimeBucket::Hour)), None, vec![measure(None, Aggregate::Count)]);
        let mut c = Chart::new(&req).unwrap();
        c.add(&message("{}", 3_600_000 + 5));
        c.add(&message("{}", 3_600_000 + 10));
        assert_eq!(c.rows(10)[0].x, Some(GroupKey::Time { ms: 3_600_000 }));
        assert_eq!(c.rows(10)[0].values, vec![Some(2.0)]);
    }

    #[test]
    fn arrays_fan_out_to_each_group_and_each_number() {
        let req = request(
            dim("value.items[*].sku", None),
            None,
            vec![
                measure(None, Aggregate::Count),
                measure(Some("value.items[*].qty"), Aggregate::Avg),
                measure(Some("value.items[*].qty"), Aggregate::Max),
                measure(Some("value.items[*]"), Aggregate::Count),
            ],
        );
        let c = chart(&req, &[r#"{"items":[{"sku":"A","qty":1},{"sku":"B","qty":3},{"sku":"A","qty":5}]}"#]);
        let rows = c.rows(10);
        assert_eq!(rows.len(), 2, "a repeated sku counts the message once");
        assert_eq!(rows[0].values, vec![Some(1.0), Some(3.0), Some(5.0), Some(3.0)]);
    }

    #[test]
    fn series_split_each_x_group() {
        let req = request(
            dim("value.day", None),
            dim("value.country", None),
            vec![measure(Some("value.total"), Aggregate::Sum)],
        );
        let c = chart(
            &req,
            &[
                r#"{"day":"mon","country":"VN","total":5}"#,
                r#"{"day":"mon","country":"US","total":9}"#,
                r#"{"day":"tue","country":"VN","total":1}"#,
            ],
        );
        let summary: Vec<_> = c.rows(10).into_iter().map(|r| (r.x, r.series, r.values[0])).collect();
        assert_eq!(
            summary,
            vec![
                (text("mon"), text("US"), Some(9.0)),
                (text("mon"), text("VN"), Some(5.0)),
                (text("tue"), text("VN"), Some(1.0))
            ]
        );
    }

    #[test]
    fn a_measure_with_no_numbers_has_no_value() {
        let req =
            request(None, None, vec![measure(Some("value.total"), Aggregate::Min), measure(None, Aggregate::Count)]);
        let c = chart(&req, &[r#"{"total":"x"}"#]);
        assert_eq!(c.rows(10), vec![ChartRow { x: None, series: None, values: vec![None, Some(1.0)] }]);
    }

    #[test]
    fn unique_values_past_the_group_cap_go_to_other() {
        let req = request(dim("value.id", None), None, vec![measure(None, Aggregate::Count)]);
        let mut c = Chart::new(&req).unwrap();
        for i in 0..MAX_GROUPS + 50 {
            c.add(&message(&format!(r#"{{"id":"{i}"}}"#), 0));
        }
        assert!(c.groups.len() <= MAX_GROUPS + 1);
        let rows = c.rows(MAX_TOP);
        assert_eq!(rows.len(), MAX_TOP + 1);
        let total: f64 = rows.iter().filter_map(|r| r.values[0]).sum();
        assert_eq!(total, (MAX_GROUPS + 50) as f64, "nothing is dropped");
    }

    #[test]
    fn median_takes_the_middle_or_averages_the_two_middle_numbers() {
        let req = request(dim("value.k", None), None, vec![measure(Some("value.n"), Aggregate::Median)]);
        let c = chart(
            &req,
            &[
                r#"{"k":"odd","n":9}"#,
                r#"{"k":"odd","n":1}"#,
                r#"{"k":"odd","n":"5"}"#,
                r#"{"k":"even","n":10}"#,
                r#"{"k":"even","n":2}"#,
                r#"{"k":"none","n":"x"}"#,
            ],
        );
        let mut summary: Vec<_> = c.rows(10).into_iter().map(|r| (r.x, r.values[0])).collect();
        summary.sort_by(|a, b| a.0.cmp(&b.0));
        assert_eq!(summary, vec![(text("even"), Some(6.0)), (text("none"), None), (text("odd"), Some(5.0))]);
    }

    #[test]
    fn distinct_counts_each_value_once_for_text_numbers_and_arrays() {
        let req = request(
            dim("value.k", None),
            None,
            vec![measure(Some("value.user"), Aggregate::Distinct), measure(Some("value.tags[*]"), Aggregate::Distinct)],
        );
        let c = chart(
            &req,
            &[
                r#"{"k":"a","user":"ada","tags":["x","y"]}"#,
                r#"{"k":"a","user":"ada","tags":["y","z"]}"#,
                r#"{"k":"a","user":7,"tags":[]}"#,
                r#"{"k":"a","user":null}"#,
            ],
        );
        assert_eq!(c.rows(10)[0].values, vec![Some(2.0), Some(3.0)]);
    }

    #[test]
    fn distinct_merged_into_other_is_not_double_counted() {
        let req = request(dim("value.k", None), None, vec![measure(Some("value.user"), Aggregate::Distinct)]);
        let c = chart(
            &req,
            &[
                r#"{"k":"a","user":"u1"}"#,
                r#"{"k":"b","user":"u1"}"#,
                r#"{"k":"c","user":"u1"}"#,
                r#"{"k":"c","user":"u2"}"#,
            ],
        );
        let other = c.rows(1).into_iter().find(|r| r.x == Some(GroupKey::Other)).unwrap();
        assert_eq!(other.values, vec![Some(1.0)], "u1 appears in both folded groups but is one user");
    }

    #[test]
    fn medians_and_distinct_counts_stop_tracking_at_the_budget() {
        let req = request(None, None, vec![measure(Some("value.n"), Aggregate::Distinct)]);
        let mut c = Chart::new(&req).unwrap();
        c.budget.left = 3;
        for i in 0..10 {
            c.add(&message(&format!(r#"{{"n":{i}}}"#), 0));
        }
        assert!(c.approximate());
        assert_eq!(c.rows(10)[0].values, vec![Some(3.0)]);
    }

    #[test]
    fn distinct_needs_a_field() {
        assert!(Chart::new(&request(None, None, vec![measure(None, Aggregate::Distinct)])).is_err());
    }

    #[test]
    fn bad_requests_fail_before_reading() {
        assert!(Chart::new(&request(None, None, vec![])).is_err());
        assert!(Chart::new(&request(None, None, vec![measure(None, Aggregate::Sum)])).is_err());
        assert!(Chart::new(&request(dim("value.", None), None, vec![measure(None, Aggregate::Count)])).is_err());
    }
}
