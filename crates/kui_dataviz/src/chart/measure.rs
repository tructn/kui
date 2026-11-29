use std::collections::HashSet;
use std::collections::hash_map::DefaultHasher;
use std::hash::{Hash, Hasher};

use kui_mql::{Field, Record};

use super::value::{number, parse_field, text_of};
use super::{Result, invalid};
use crate::{Aggregate, Measure};

pub(super) struct MeasureSpec {
    field: Option<Field>,
    pub(super) aggregate: Aggregate,
}

impl MeasureSpec {
    pub(super) fn parse(measure: &Measure) -> Result<MeasureSpec> {
        let field = measure.field.as_deref().map(parse_field).transpose()?;
        if field.is_none() && measure.aggregate != Aggregate::Count {
            return Err(invalid(format!("{:?} needs a field", measure.aggregate)));
        }
        Ok(MeasureSpec { field, aggregate: measure.aggregate })
    }

    /// What `record` adds to its groups; empty when it has nothing for this measure.
    pub(super) fn samples<R: Record + ?Sized>(&self, record: &R) -> Samples {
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

pub(super) enum Samples {
    Numbers(Vec<f64>),
    /// Hashes of the values, for counting different ones without keeping them.
    Keys(Vec<u64>),
}

impl Samples {
    pub(super) fn is_empty(&self) -> bool {
        match self {
            Samples::Numbers(v) => v.is_empty(),
            Samples::Keys(v) => v.is_empty(),
        }
    }
}

/// How many values medians and distinct counts may keep, across the whole chart. A topic of
/// unique ids would otherwise grow without limit; past it they are approximate.
pub(super) const MAX_TRACKED_VALUES: usize = 1_000_000;

pub(super) struct Budget {
    pub(super) left: usize,
    pub(super) exceeded: bool,
}

impl Budget {
    pub(super) fn take(&mut self) -> bool {
        if self.left == 0 {
            self.exceeded = true;
            return false;
        }
        self.left -= 1;
        true
    }
}

#[derive(Clone)]
pub(super) struct Acc {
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
    pub(super) fn add(&mut self, aggregate: Aggregate, samples: &Samples, budget: &mut Budget) {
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

    pub(super) fn merge(&mut self, other: &Acc) {
        self.n += other.n;
        self.sum += other.sum;
        self.min = self.min.min(other.min);
        self.max = self.max.max(other.max);
        self.distinct.extend(&other.distinct);
        self.numbers.extend_from_slice(&other.numbers);
    }

    pub(super) fn result(&self, aggregate: Aggregate) -> Option<f64> {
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

pub(super) fn median(numbers: &[f64]) -> Option<f64> {
    if numbers.is_empty() {
        return None;
    }
    let mut sorted = numbers.to_vec();
    sorted.sort_unstable_by(f64::total_cmp);
    let mid = sorted.len() / 2;
    Some(if sorted.len() % 2 == 1 { sorted[mid] } else { (sorted[mid - 1] + sorted[mid]) / 2.0 })
}

pub(super) fn hash_of(text: &str) -> u64 {
    let mut hasher = DefaultHasher::new();
    text.hash(&mut hasher);
    hasher.finish()
}
