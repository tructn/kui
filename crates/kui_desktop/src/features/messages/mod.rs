//! Browsing (reading), producing, exporting and charting messages.
//!
//! `window.rs`, `codec.rs` and `export.rs` are pure helpers so the tricky parts
//! (which offsets to read, how to show bytes, file formats) are unit-testable
//! without Kafka.

mod chart;
mod chart_export;
mod codec;
pub mod commands;
mod export;
mod headers;
pub mod model;
mod query;
pub mod service;
mod window;
