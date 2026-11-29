/// Longest stem `safe_stem` returns, so a long chart or Action name can't exceed a path limit.
const MAX_STEM_CHARS: usize = 80;

/// A name the user typed, made safe as a file name on every system: letters, digits, `-` and
/// `_`, so it can't name another folder. `fallback` when nothing is left.
pub fn safe_stem(name: &str, fallback: &str) -> String {
    let clean: String = name
        .chars()
        .map(|c| if c.is_alphanumeric() || c == '-' || c == '_' { c } else { '-' })
        .take(MAX_STEM_CHARS)
        .collect();
    let trimmed = clean.trim_matches('-');
    if trimmed.is_empty() { fallback.to_string() } else { trimmed.to_string() }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_cannot_escape_the_folder_or_be_empty() {
        assert_eq!(safe_stem("../../etc/passwd", "chart"), "etc-passwd");
        assert_eq!(safe_stem("///", "chart"), "chart");
        assert_eq!(safe_stem(&"a".repeat(500), "chart").len(), MAX_STEM_CHARS);
        assert_eq!(safe_stem("Sum of total by status", "chart"), "Sum-of-total-by-status");
    }
}
