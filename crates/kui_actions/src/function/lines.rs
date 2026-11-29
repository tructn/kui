//! Splits a process's output into lines for the console, bounded so a function
//! that prints without newlines can't grow one line without limit.

/// A longer line is cut here and the rest of it dropped.
pub const MAX_LINE_BYTES: usize = 4096;

#[derive(Default)]
pub struct LineSplitter {
    line: Vec<u8>,
    /// The current line was already cut; skip until its newline.
    cut: bool,
}

impl LineSplitter {
    pub fn push(&mut self, bytes: &[u8], mut emit: impl FnMut(String)) {
        for &b in bytes {
            if b == b'\n' {
                if !self.cut {
                    emit(self.take());
                }
                self.line.clear();
                self.cut = false;
            } else if !self.cut {
                self.line.push(b);
                if self.line.len() >= MAX_LINE_BYTES {
                    emit(format!("{}…", self.take()));
                    self.line.clear();
                    self.cut = true;
                }
            }
        }
    }

    /// The last line, when the output didn't end with a newline.
    pub fn finish(mut self, emit: impl FnOnce(String)) {
        if !self.cut && !self.line.is_empty() {
            emit(self.take());
        }
    }

    fn take(&mut self) -> String {
        let line = self.line.strip_suffix(b"\r").unwrap_or(&self.line);
        String::from_utf8_lossy(line).into_owned()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn split(chunks: &[&[u8]]) -> Vec<String> {
        let mut lines = Vec::new();
        let mut splitter = LineSplitter::default();
        for chunk in chunks {
            splitter.push(chunk, |l| lines.push(l));
        }
        splitter.finish(|l| lines.push(l));
        lines
    }

    #[test]
    fn joins_lines_across_reads_and_drops_carriage_returns() {
        assert_eq!(split(&[b"hel", b"lo\r\nwor", b"ld\n\nend"]), ["hello", "world", "", "end"]);
    }

    #[test]
    fn cuts_long_lines_and_skips_their_rest() {
        let long = vec![b'x'; MAX_LINE_BYTES * 3];
        let lines = split(&[&long, b"\nnext\n"]);
        assert_eq!(lines.len(), 2);
        assert_eq!(lines[0].len(), MAX_LINE_BYTES + '…'.len_utf8());
        assert_eq!(lines[1], "next");
    }

    #[test]
    fn replaces_invalid_utf8() {
        assert_eq!(split(&[b"a\xffb\n"]), ["a\u{fffd}b"]);
    }
}
