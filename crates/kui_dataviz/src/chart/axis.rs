use kui_mql::{Field, Record};
use serde_json::Value;

use super::Result;
use super::value::{bucket_start, parse_field, text_key, time_ms};
use crate::{Dimension, GroupKey, TimeBucket};

/// Keys one message adds to an axis (each element of `[*]` is one).
const MAX_KEYS_PER_MESSAGE: usize = 100;

/// An x axis or series: what each message is grouped by.
pub(super) struct Axis {
    field: Field,
    pub(super) bucket: Option<TimeBucket>,
}

impl Axis {
    pub(super) fn parse(dimension: &Dimension) -> Result<Axis> {
        Ok(Axis { field: parse_field(&dimension.field)?, bucket: dimension.bucket })
    }

    /// The groups `record` belongs to: one per distinct value, or `Missing` when it has none.
    pub(super) fn keys<R: Record + ?Sized>(&self, record: &R) -> Vec<GroupKey> {
        let mut keys: Vec<GroupKey> = self.field.values(record).iter().filter_map(|v| self.key(v)).collect();
        keys.sort_unstable();
        keys.dedup();
        keys.truncate(MAX_KEYS_PER_MESSAGE);
        if keys.is_empty() {
            keys.push(GroupKey::Missing);
        }
        keys
    }

    pub(super) fn key(&self, value: &Value) -> Option<GroupKey> {
        match self.bucket {
            Some(bucket) => time_ms(value).and_then(|ms| bucket_start(ms, bucket)).map(|ms| GroupKey::Time { ms }),
            None if value.is_null() => None,
            None => Some(GroupKey::Text { text: text_key(value) }),
        }
    }
}

/// The x group of each distinct value of one field, or of each combination of several.
pub(super) fn x_keys<R: Record + ?Sized>(axes: &[Axis], record: &R) -> Vec<Option<GroupKey>> {
    match axes {
        [] => vec![None],
        [axis] => axis_keys(Some(axis), record),
        _ => {
            let mut combos: Vec<Vec<GroupKey>> = vec![Vec::new()];
            for axis in axes {
                let keys = axis.keys(record);
                combos = combos
                    .iter()
                    .flat_map(|done| {
                        keys.iter().map(move |key| {
                            let mut parts = done.clone();
                            parts.push(key.clone());
                            parts
                        })
                    })
                    .take(MAX_KEYS_PER_MESSAGE)
                    .collect();
            }
            combos.into_iter().map(|parts| Some(GroupKey::Combo { parts })).collect()
        }
    }
}

pub(super) fn axis_keys<R: Record + ?Sized>(axis: Option<&Axis>, record: &R) -> Vec<Option<GroupKey>> {
    match axis {
        Some(axis) => axis.keys(record).into_iter().map(Some).collect(),
        None => vec![None],
    }
}
