use std::collections::VecDeque;

use crate::model::{OutputLine, Stream};

/// The console keeps this many of the newest lines, and at most `MAX_BYTES` of text. The whole console crosses
/// IPC on every refresh, so the byte budget bounds that payload when lines are long.
pub const MAX_LINES: usize = 10_000;
const MAX_BYTES: usize = 4 * 1024 * 1024;

/// A function's output lines, oldest dropped first.
#[derive(Debug, Default)]
pub struct Console {
    lines: VecDeque<OutputLine>,
    bytes: usize,
    next_seq: u64,
}

impl Console {
    pub fn push(&mut self, stream: Stream, text: String) {
        let seq = self.next_seq;
        self.next_seq += 1;
        self.bytes += text.len();
        self.lines.push_back(OutputLine { seq, stream, text });
        while self.lines.len() > MAX_LINES || (self.bytes > MAX_BYTES && self.lines.len() > 1) {
            if let Some(old) = self.lines.pop_front() {
                self.bytes -= old.text.len();
            }
        }
    }

    pub fn lines(&self) -> Vec<OutputLine> {
        self.lines.iter().cloned().collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_only_the_newest_lines_in_order() {
        let mut console = Console::default();
        for n in 0..MAX_LINES + 5 {
            console.push(Stream::Stdout, n.to_string());
        }
        let lines = console.lines();
        assert_eq!(lines.len(), MAX_LINES);
        assert_eq!((lines[0].seq, lines[0].text.as_str()), (5, "5"));
    }

    #[test]
    fn long_lines_are_evicted_by_the_byte_budget() {
        let mut console = Console::default();
        let line = "x".repeat(super::super::lines::MAX_LINE_BYTES);
        for _ in 0..(MAX_BYTES / line.len() + 50) {
            console.push(Stream::Stdout, line.clone());
        }
        let lines = console.lines();
        let bytes: usize = lines.iter().map(|l| l.text.len()).sum();
        assert!(bytes <= MAX_BYTES, "console holds {bytes} bytes");
        assert!(lines.len() < MAX_LINES);
    }

    #[test]
    fn always_keeps_the_latest_line_even_over_budget() {
        let mut console = Console::default();
        console.push(Stream::Kui, "x".repeat(MAX_BYTES + 1));
        assert_eq!(console.lines().len(), 1);
    }
}
