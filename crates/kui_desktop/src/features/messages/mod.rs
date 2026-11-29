//! Browsing (reading), producing, exporting and charting messages.
//!
//! `reader.rs` reads ranges of a topic for every operation here. `window.rs`, `codec.rs`
//! and `export.rs` are pure helpers so the tricky parts (which offsets to read, how to show
//! bytes, file formats) are unit-testable without Kafka; charts are aggregated by the
//! `kui_dataviz` crate.

mod chart_export;
mod codec;
pub mod commands;
mod export;
mod headers;
pub mod model;
mod query;
mod reader;
pub mod service;
mod window;
