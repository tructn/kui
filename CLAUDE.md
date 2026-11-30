# KUI

Desktop Kafka UI: Tauri 2 (Rust, rdkafka) backend with a React 19 + TypeScript frontend built by Vite.

- `crates/kui_kafka` Kafka client layer, `crates/kui_mql` message query language, `crates/kui_dataviz` chart
  aggregation, `crates/kui_actions` Actions runtime, `crates/kui_desktop` Tauri app
- `frontend/` UI, `e2e/` WebdriverIO suite (runs in Docker)
- Each crate has its own guide in `docs/`: `KUI_KAFKA.md`, `KUI_MQL.md`, `KUI_DATAVIZ.md`, `KUI_ACTIONS.md`,
  `KUI_DESKTOP.md`. Update the guide when you change a crate's behavior, limits or module layout.
- The Cargo workspace root is the repo root. Run `cargo` and `bun` from there.

## Commands

```bash
bun run tauri dev      # first build compiles librdkafka, takes minutes
bun run kafka:up       # local Kafka on :9092 with demo data
bun run lint           # cargo fmt --check + clippy -D warnings
bun run test           # bun test frontend && cargo test
bunx tsc --noEmit      # frontend typecheck (not part of `bun run test`)
bun run test:e2e       # Docker only
```

Run lint, tests and `tsc --noEmit` for the side you changed before calling work done.

## Standards

Code should explain itself: add a comment only when the code is not obvious.

Follow @docs/CODE_STANDARDS.md for architecture, language rules, security and comments. Workflow, commit format
and releasing are in @CONTRIBUTING.md.

## graphify

Knowledge graph in `graphify-out/`; full rules in `docs/GRAPHIFY.md`.

- Use graphify first for codebase questions: `graphify query "<question>"` before grep or reading source (also `path`, `explain`, `section`). Pass this rule to exploring subagents. Fall back to default tools if graphify is unavailable, unsuitable or insufficient.
- After modifying code, run `graphify update .`.
