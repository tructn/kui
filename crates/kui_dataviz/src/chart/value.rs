use chrono::{DateTime, Datelike, Days, NaiveTime, Utc};
use kui_mql::Field;
use serde_json::Value;

use super::{Result, invalid};
use crate::TimeBucket;

/// Characters of a text value kept as its group's name.
const MAX_KEY_CHARS: usize = 200;

pub(super) fn parse_field(input: &str) -> Result<Field> {
    Field::parse(input)
        .map_err(|e| invalid(format!("Invalid field '{}': {e}", input.chars().take(80).collect::<String>())))
}

/// A number, or text that is one (`"12.50"`). Infinities and NaN are skipped so one bad value can't poison a sum.
pub(super) fn number(value: &Value) -> Option<f64> {
    match value {
        Value::Number(n) => n.as_f64(),
        Value::String(s) => s.trim().parse().ok(),
        _ => None,
    }
    .filter(|n: &f64| n.is_finite())
}

/// Epoch millis from a number (taken as millis) or a date written as text.
pub(super) fn time_ms(value: &Value) -> Option<i64> {
    match value {
        Value::Number(n) => n.as_i64().or_else(|| n.as_f64().filter(|f| f.is_finite()).map(|f| f as i64)),
        Value::String(s) => kui_mql::parse_date(s).or_else(|| s.trim().parse().ok()),
        _ => None,
    }
}

pub(super) fn bucket_start(ms: i64, bucket: TimeBucket) -> Option<i64> {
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

pub(super) fn text_of(value: &Value) -> std::borrow::Cow<'_, str> {
    match value {
        Value::String(s) => std::borrow::Cow::Borrowed(s.as_str()),
        other => std::borrow::Cow::Owned(other.to_string()),
    }
}

pub(super) fn text_key(value: &Value) -> String {
    text_of(value).chars().take(MAX_KEY_CHARS).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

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
}
