use std::collections::HashMap;
use std::collections::hash_map::Entry;

use super::GroupId;
use super::measure::Acc;
use crate::{Aggregate, GroupKey};

/// Position of every x value: in time (or text) order when `chronological`, otherwise largest
/// first by the first measure. `Missing` and `Other` always come last.
pub(super) fn order(
    groups: &HashMap<GroupId, Vec<Acc>>,
    first: Aggregate,
    chronological: bool,
) -> HashMap<GroupKey, usize> {
    let mut totals: HashMap<&GroupKey, Acc> = HashMap::new();
    for (id, accs) in groups {
        if let Some(key) = id {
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

/// Merges the groups of all but the `keep` largest text values into `Other`.
pub(super) fn fold_rare(
    groups: HashMap<GroupId, Vec<Acc>>,
    keep: usize,
    first: Aggregate,
) -> HashMap<GroupId, Vec<Acc>> {
    let ranks = order(&groups, first, false);
    let mut folded: HashMap<GroupId, Vec<Acc>> = HashMap::with_capacity(groups.len().min(keep + 2));
    for (mut id, accs) in groups {
        if let Some(key @ (GroupKey::Text { .. } | GroupKey::Combo { .. })) = &id
            && ranks[key] >= keep
        {
            id = Some(GroupKey::Other);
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
