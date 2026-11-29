//! Every message is added as it is read and then dropped; only the groups are kept, and
//! their number is capped, so a topic of unique ids can't exhaust memory.

mod axis;
mod measure;
mod rank;
mod value;

use std::collections::HashMap;

use kui_mql::Record;

use crate::{ChartRow, ChartSpec, GroupKey, SpecError};
use axis::{Axis, axis_keys, x_keys};
use measure::{Acc, Budget, MAX_TRACKED_VALUES, MeasureSpec, Samples};
use rank::{Part, fold_rare, order};

type Result<T> = std::result::Result<T, SpecError>;

fn invalid(message: impl Into<String>) -> SpecError {
    SpecError(message.into())
}

/// Distinct (x, series) groups tracked. Values first seen after that go to `Other`.
const MAX_GROUPS: usize = 20_000;
const MAX_TOP: usize = 100;
/// Series kept per chart; past this many lines or stacks can't be told apart.
const MAX_SERIES: usize = 10;
const MAX_MEASURES: usize = 8;
/// Fields the x axis can combine; each adds a factor to the number of groups.
const MAX_X_AXES: usize = 3;

/// (x, series); `None` where the chart has no such axis.
type GroupId = (Option<GroupKey>, Option<GroupKey>);

pub struct Chart {
    x: Vec<Axis>,
    series: Option<Axis>,
    measures: Vec<MeasureSpec>,
    top: usize,
    groups: HashMap<GroupId, Vec<Acc>>,
    matched: u64,
    missing: Vec<u64>,
    budget: Budget,
}

impl Chart {
    /// Checks `spec` before anything is read, so a bad field fails fast.
    pub fn new(spec: &ChartSpec) -> Result<Chart> {
        if spec.measures.is_empty() {
            return Err(invalid("Add a measure to chart"));
        }
        if spec.measures.len() > MAX_MEASURES {
            return Err(invalid(format!("A chart shows at most {MAX_MEASURES} measures")));
        }
        if spec.x.len() > MAX_X_AXES {
            return Err(invalid(format!("The x axis combines at most {MAX_X_AXES} fields")));
        }
        Ok(Chart {
            x: spec.x.iter().map(Axis::parse).collect::<Result<_>>()?,
            series: spec.series.as_ref().map(Axis::parse).transpose()?,
            measures: spec.measures.iter().map(MeasureSpec::parse).collect::<Result<_>>()?,
            top: spec.top.clamp(1, MAX_TOP),
            groups: HashMap::new(),
            matched: 0,
            missing: vec![0; spec.measures.len()],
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
        let xs = x_keys(&self.x, record);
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
    /// the ones past `ChartSpec::top` (or `MAX_SERIES` for series) merged into `Other`; the
    /// periods of a time axis are all kept, in time order.
    pub fn rows(&self) -> Vec<ChartRow> {
        let first = self.measures[0].aggregate;
        let mut groups = self.groups.clone();
        let x_categorical = self.x.iter().any(|a| a.bucket.is_none());
        let series_categorical = self.series.as_ref().is_some_and(|a| a.bucket.is_none());
        if series_categorical {
            groups = fold_rare(groups, Part::Series, MAX_SERIES, first);
        }
        if x_categorical {
            groups = fold_rare(groups, Part::X, self.top, first);
        }
        let x_order = order(&groups, Part::X, first, !x_categorical);
        let series_order = order(&groups, Part::Series, first, !series_categorical);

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

#[cfg(test)]
mod tests {
    use kui_mql::Record;

    use super::*;
    use crate::{Aggregate, ChartRow, Dimension, Measure, TimeBucket};

    struct Message {
        value: String,
        timestamp: i64,
    }

    impl Record for Message {
        fn partition(&self) -> i32 {
            0
        }

        fn offset(&self) -> i64 {
            0
        }

        fn timestamp(&self) -> Option<i64> {
            Some(self.timestamp)
        }

        fn key(&self) -> Option<kui_mql::Payload<'_>> {
            None
        }

        fn value(&self) -> Option<kui_mql::Payload<'_>> {
            Some(kui_mql::Payload { text: &self.value, utf8: true })
        }

        fn headers(&self) -> impl Iterator<Item = (&str, Option<&str>)> {
            std::iter::empty()
        }
    }

    fn message(value: &str, timestamp: i64) -> Message {
        Message { value: value.to_string(), timestamp }
    }

    fn dim(field: &str, bucket: Option<TimeBucket>) -> Option<Dimension> {
        Some(Dimension { field: field.to_string(), bucket })
    }

    fn measure(field: Option<&str>, aggregate: Aggregate) -> Measure {
        Measure { field: field.map(str::to_string), aggregate }
    }

    fn request(x: Option<Dimension>, series: Option<Dimension>, measures: Vec<Measure>) -> ChartSpec {
        ChartSpec { x: x.into_iter().collect(), series, measures, top: 10 }
    }

    fn chart(request: &ChartSpec, values: &[&str]) -> Chart {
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
        let rows = c.rows();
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
        let req = ChartSpec { top: 2, ..request(dim("value.c", None), None, vec![measure(None, Aggregate::Count)]) };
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
        let rows = c.rows();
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
        let summary: Vec<_> = c.rows().iter().map(|r| (r.x.clone(), r.values[0])).collect();
        assert_eq!(
            summary,
            vec![(day("2026-10-01"), Some(1.0)), (day("2026-10-02"), Some(2.0)), (Some(GroupKey::Missing), Some(1.0))]
        );
    }

    #[test]
    fn the_kafka_timestamp_can_be_the_time_axis() {
        let req = request(dim("timestamp", Some(TimeBucket::Hour)), None, vec![measure(None, Aggregate::Count)]);
        let mut c = Chart::new(&req).unwrap();
        c.add(&message("{}", 3_600_000 + 5));
        c.add(&message("{}", 3_600_000 + 10));
        assert_eq!(c.rows()[0].x, Some(GroupKey::Time { ms: 3_600_000 }));
        assert_eq!(c.rows()[0].values, vec![Some(2.0)]);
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
        let rows = c.rows();
        assert_eq!(rows.len(), 2, "a repeated sku counts the message once");
        assert_eq!(rows[0].values, vec![Some(1.0), Some(3.0), Some(5.0), Some(3.0)]);
    }

    #[test]
    fn several_x_fields_group_by_each_combination() {
        let mut req = request(dim("value.country", None), None, vec![measure(None, Aggregate::Count)]);
        req.x.extend(dim("value.status", None));
        let c = chart(
            &req,
            &[
                r#"{"country":"VN","status":"paid"}"#,
                r#"{"country":"VN","status":"paid"}"#,
                r#"{"country":"VN","status":"new"}"#,
                r#"{"country":"US"}"#,
            ],
        );
        let combo = |a: &str, b: Option<&str>| {
            Some(GroupKey::Combo {
                parts: vec![
                    GroupKey::Text { text: a.into() },
                    b.map_or(GroupKey::Missing, |t| GroupKey::Text { text: t.into() }),
                ],
            })
        };
        let summary: Vec<_> = c.rows().into_iter().map(|r| (r.x, r.values[0])).collect();
        assert_eq!(
            summary,
            vec![
                (combo("VN", Some("paid")), Some(2.0)),
                (combo("US", None), Some(1.0)),
                (combo("VN", Some("new")), Some(1.0))
            ]
        );
    }

    #[test]
    fn too_many_x_fields_are_refused() {
        let mut req = request(dim("value.a", None), None, vec![measure(None, Aggregate::Count)]);
        for field in ["value.b", "value.c", "value.d"] {
            req.x.extend(dim(field, None));
        }
        assert!(Chart::new(&req).is_err());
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
        let summary: Vec<_> = c.rows().into_iter().map(|r| (r.x, r.series, r.values[0])).collect();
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
        assert_eq!(c.rows(), vec![ChartRow { x: None, series: None, values: vec![None, Some(1.0)] }]);
    }

    #[test]
    fn unique_values_past_the_group_cap_go_to_other() {
        let req =
            ChartSpec { top: MAX_TOP, ..request(dim("value.id", None), None, vec![measure(None, Aggregate::Count)]) };
        let mut c = Chart::new(&req).unwrap();
        for i in 0..MAX_GROUPS + 50 {
            c.add(&message(&format!(r#"{{"id":"{i}"}}"#), 0));
        }
        assert!(c.groups.len() <= MAX_GROUPS + 1);
        let rows = c.rows();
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
        let mut summary: Vec<_> = c.rows().into_iter().map(|r| (r.x, r.values[0])).collect();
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
        assert_eq!(c.rows()[0].values, vec![Some(2.0), Some(3.0)]);
    }

    #[test]
    fn distinct_merged_into_other_is_not_double_counted() {
        let req = ChartSpec {
            top: 1,
            ..request(dim("value.k", None), None, vec![measure(Some("value.user"), Aggregate::Distinct)])
        };
        let c = chart(
            &req,
            &[
                r#"{"k":"a","user":"u1"}"#,
                r#"{"k":"b","user":"u1"}"#,
                r#"{"k":"c","user":"u1"}"#,
                r#"{"k":"c","user":"u2"}"#,
            ],
        );
        let other = c.rows().into_iter().find(|r| r.x == Some(GroupKey::Other)).unwrap();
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
        assert_eq!(c.rows()[0].values, vec![Some(3.0)]);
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
