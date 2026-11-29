use std::collections::HashMap;
use std::collections::hash_map::Entry;

use super::measure::Acc;
use super::{GroupId, MAX_SERIES};
use crate::{Aggregate, GroupKey};

#[derive(Clone, Copy)]
pub(super) enum Part {
    X,
    Series,
}

impl Part {
    pub(super) fn of(self, id: &GroupId) -> Option<&GroupKey> {
        match self {
            Part::X => id.0.as_ref(),
            Part::Series => id.1.as_ref(),
        }
    }

    pub(super) fn set(self, id: &mut GroupId, key: GroupKey) {
        match self {
            Part::X => id.0 = Some(key),
            Part::Series => id.1 = Some(key),
        }
    }
}

/// Position of every value of one axis: in time (or text) order when `chronological`, otherwise
/// largest first by the first measure. `Missing` and `Other` always come last.
pub(super) fn order(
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
pub(super) fn fold_rare(
    groups: HashMap<GroupId, Vec<Acc>>,
    part: Part,
    keep: usize,
    first: Aggregate,
) -> HashMap<GroupId, Vec<Acc>> {
    let ranks = order(&groups, part, first, false);
    let mut folded: HashMap<GroupId, Vec<Acc>> = HashMap::with_capacity(groups.len().min(keep * MAX_SERIES + 2));
    for (mut id, accs) in groups {
        if let Some(key @ (GroupKey::Text { .. } | GroupKey::Combo { .. })) = part.of(&id)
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
