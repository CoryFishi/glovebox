use indexmap::IndexMap;
use std::hash::Hash;

/// What `Map.groupBy` does. The connector runs on Node.js 20, which doesn't have it.
pub fn group_by<T, K: Eq + Hash>(all: impl IntoIterator<Item = T>, mut key_of: impl FnMut(&T, usize) -> K) -> IndexMap<K, Vec<T>> {
    let mut groups = IndexMap::new();
    for (at, one) in all.into_iter().enumerate() {
        groups.entry(key_of(&one, at)).or_insert_with(Vec::new).push(one);
    }
    groups
}
bridge! {}

#[cfg(test)]
mod tests {
    #[test]
    fn keeps_first_seen_order() {
        let groups = super::group_by(["a", "b", "c"], |_, at| at % 2 == 0);
        assert_eq!(groups.into_iter().collect::<Vec<_>>(), [(true, vec!["a", "c"]), (false, vec!["b"])]);
    }
}
