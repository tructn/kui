//! IDE config files are JSON with comments and trailing commas: VS Code's own
//! `launch.json` template starts with `//` lines. serde_json accepts neither.

use serde_json::Value;

/// Parses JSON with `//` and `/* */` comments and trailing commas. Comments
/// don't survive a write back; the file is rewritten as plain JSON.
pub fn parse(text: &str) -> serde_json::Result<Value> {
    serde_json::from_str(&strip(text))
}

fn strip(text: &str) -> String {
    let text = text.strip_prefix('\u{feff}').unwrap_or(text);
    let mut out = String::with_capacity(text.len());
    let mut chars = text.chars().peekable();
    let mut in_string = false;
    while let Some(c) = chars.next() {
        if in_string {
            out.push(c);
            match c {
                '\\' => out.extend(chars.next()),
                '"' => in_string = false,
                _ => {}
            }
            continue;
        }
        match c {
            '"' => {
                in_string = true;
                out.push(c);
            }
            '/' if chars.peek() == Some(&'/') => {
                // Keep the newline so serde's line numbers still match the file.
                for c in chars.by_ref() {
                    if c == '\n' {
                        out.push('\n');
                        break;
                    }
                }
            }
            '/' if chars.peek() == Some(&'*') => {
                chars.next();
                let mut last = '\0';
                for c in chars.by_ref() {
                    if c == '\n' {
                        out.push('\n');
                    }
                    if last == '*' && c == '/' {
                        break;
                    }
                    last = c;
                }
            }
            '}' | ']' => {
                let kept = out.trim_end().len();
                if out[..kept].ends_with(',') {
                    out.replace_range(kept - 1..kept, "");
                }
                out.push(c);
            }
            _ => out.push(c),
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn reads_vs_codes_launch_template() {
        let text = "\u{feff}{\n  // Use IntelliSense to learn about possible attributes.\n  \"version\": \"0.2.0\",\n  /* none yet */\n  \"configurations\": [\n    { \"name\": \"a\", },\n  ],\n}\n";
        assert_eq!(parse(text).unwrap(), json!({ "version": "0.2.0", "configurations": [{ "name": "a" }] }));
    }

    #[test]
    fn leaves_comment_markers_and_commas_inside_strings() {
        let text = r#"{ "url": "http://x//y", "glob": "/* ,] */", "quote": "a\"//b", }"#;
        assert_eq!(parse(text).unwrap(), json!({ "url": "http://x//y", "glob": "/* ,] */", "quote": "a\"//b" }));
    }

    #[test]
    fn keeps_line_numbers_for_errors() {
        let error = parse("{\n// one\n/* two\nthree */\n  oops\n}").unwrap_err();
        assert_eq!(error.line(), 5);
    }
}
