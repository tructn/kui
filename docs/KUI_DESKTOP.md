# The `kui_desktop` crate

`crates/kui_desktop` is the Tauri 2 app: the only crate that knows about windows, IPC and the OS. It wires the
other crates ([`kui_kafka`](KUI_KAFKA.md), [`kui_mql`](KUI_MQL.md), [`kui_dataviz`](KUI_DATAVIZ.md),
[`kui_actions`](KUI_ACTIONS.md)) into **commands** the React UI calls, and owns everything stored on disk.

| If you want to... | Read |
|---|---|
| Know what the crate does | [1. Purpose](#1-purpose) |
| See the layout | [2. Architecture](#2-architecture) |
| Follow one UI call | [3. Life of a command](#3-life-of-a-command) |
| Learn what each feature does | [4. Features](#4-features) |
| Learn what is saved where | [5. Files and secrets](#5-files-and-secrets) |
| Find shared plumbing | [6. Shared modules](#6-shared-modules) |
| Know the bounds that protect the app | [7. Limits and safety](#7-limits-and-safety) |
| Run the tests | [8. Testing](#8-testing) |
| Add a command or a feature | [9. How to change things](#9-how-to-change-things) |

---

## 1. Purpose

- **Adapts** the UI to the libraries: a command takes JSON from the webview, calls a service and returns JSON.
- **Owns state and storage**: saved clusters (with secrets in the OS keychain), Actions, settings, cached Kafka
  clients, running tasks.
- **Does the blocking work off the async runtime**: librdkafka calls go through `run_blocking`.
- **Treats the webview as untrusted.** Every command validates its input in Rust.

It contains no Kafka client logic (that is `kui_kafka`), no query language, no chart maths and no Lambda runtime.

## 2. Architecture

```mermaid
flowchart TB
    UI["React UI<br/>callCommand(name, args)"] -->|IPC| CMD
    subgraph kui_desktop
        CMD["features/&lt;name&gt;/commands.rs<br/>thin #[tauri::command]"] --> SVC["service.rs<br/>logic, no Tauri types"]
        SVC --> MODEL["model.rs<br/>serde types over IPC"]
        CMD -.-> ST["AppState / ActionsState / SettingsStore"]
    end
    SVC --> K[kui_kafka]
    SVC --> Q[kui_mql]
    SVC --> D[kui_dataviz]
    SVC --> A[kui_actions]
```

Every feature has the same three files, as set out in `docs/CODE_STANDARDS.md`:

| File | Role |
|---|---|
| `commands.rs` | The entry points the UI calls. Parses nothing itself; gets state, calls the service, maps the error |
| `service.rs` | The logic. Takes `&KafkaClients` and plain values, so it has no Tauri types and tests without a window |
| `model.rs` | Request and response structs. Hand-mirrored by the frontend's `features/<name>/types.ts` |

Features **never depend on each other**. Shared code goes to `kui_kafka` or to the modules in
[section 6](#6-shared-modules).

`lib.rs` only wires things together: it loads the stores from the config directory, manages the state objects,
sizes the window, and lists every command in `generate_handler!`. A command that is not in that list does not
exist for the UI.

## 3. Life of a command

Take `browse_messages`:

1. The UI calls `callCommand("browse_messages", { ... })` (`frontend/lib/invoke.ts`).
2. `messages/commands.rs` receives it, gets the cluster's `KafkaClients` from `AppState::clients(id)`, which
   connects on first use and caches the result, and awaits `run_blocking(...)`.
3. `run_blocking` moves the work onto Tauri's blocking pool so the IPC runtime is never stalled.
4. `messages::service::browse` reads, filters and merges, and returns a `BrowsePage`.
5. An `Error` serializes to a **plain string**; the UI shows it as is. Kafka errors are already worded by
   `kui_kafka::connection::describe`.

Long jobs (live tail, data generation, an Action run) take a **task id** chosen by the UI. `tasks.rs` keeps a
registry of cancel flags, so `cancel_task` works even before the starting command returns. A `CancelToken`
unregisters itself on drop. Progress and rows come back over a Tauri channel.

## 4. Features

| Feature | Commands | What it does |
|---|---|---|
| `clusters` | `list_clusters`, `save_cluster`, `delete_cluster`, `test_connection` | Saved cluster definitions. `store.rs` keeps the list, `secrets.rs` moves secret fields into the OS keychain |
| `brokers` | `cluster_overview` | Brokers with their leader and replica partition counts, topic and partition totals, and under-replicated and offline partitions |
| `topics` | `list_topics`, `topic_detail`, `create_topic`, `delete_topics` | Topic list with sizes and partitions; delete reports each topic separately and refuses internal topics |
| `messages` | `browse_messages`, `tail_messages`, `chart_messages`, `produce_message`, `copy_messages`, `export_messages`, `export_chart`, `check_message_query` | Reading, searching, live tail, charts, produce, copy and export |
| `generator` | `list_generators`, `preview_records`, `generate_records` | Fake records from `{{placeholder}}` templates, throttled and cancellable |
| `consumer_groups` | `list_consumer_groups`, `consumer_group_detail`, `consumer_group_activity`, `consumer_group_lags`, `topic_consumer_groups`, `delete_consumer_group` | Groups, members, per-partition lag, last activity |
| `actions` | `list_actions`, `save_action`, `start_action`, `stop_action`, `send_to_action`, `action_history`, `set_up_function`, `start_test_tool` and more | Saves Actions and run logs, links function folders, adapts `kui_actions` to commands |

There are also app-level commands: `load_settings`, `save_setting`, `check_for_update`, `install_update`,
`cancel_task`.

### 4.1 `messages` in more detail

The largest feature. Reading is built from small, separately tested pieces:

| File | Role |
|---|---|
| `reader.rs` | Reads ranges with a **throwaway consumer**: manual assignment, no group, no commits, so browsing never affects a real group. Browse, search, export and charts all go through it |
| `window.rs` | Pure paging logic: the start offset of each partition, the window of a page, and a k-way merge of the partitions' reads into one page ordered by time. A *cursor* (per-partition position) lets the next page resume exactly where this one stopped |
| `codec.rs` | Bytes to display text (UTF-8, else hex) under a byte **budget**; header limits |
| `headers.rs` | Reads headers through librdkafka directly, because rdkafka's own iterator `unwrap`s a UTF-8 conversion of header names and one hostile record would abort the app |
| `query.rs` | Implements `kui_mql::Record` for `Message` and parses the optional filter |
| `export.rs` | `ExportWriter`: streams JSON, NDJSON or CSV one message at a time. CSV cells starting `=`, `+`, `-` or `@` get a leading `'` against formula injection |
| `chart_export.rs` | Validates a chart's CSV or PNG (format, size, PNG signature) before it is written |
| `service.rs` | `browse`, `export_to_file`, `chart`, `tail`, `produce`, `copy` |

**Searching** does not make Kafka do the work. KUI reads messages and tests each against the MQL query, in chunks
of 500. One page stops after **50,000 messages or 5 seconds**. Matching uses the whole payload, not the cut text
the UI receives: a cut message's raw bytes are kept for that chunk (up to 64 MB), then dropped.

**Writes** are explicit user actions. `produce`, `copy` and `generate` refuse internal topics (`ensure_writable`), and
exports write to `<path>.part` and rename at the end, so a failed export never leaves a half file.

### 4.2 `actions`

The logic is in `kui_actions` (see [KUI_ACTIONS.md](KUI_ACTIONS.md)). This feature adds what needs the app:

- `store.rs` saves Actions to `actions.json`. They hold **no secrets**; the cluster is referenced by id.
- `projects.rs` saves each Action's function folder to `function-projects.json`, kept apart because a folder only
  means something on this machine. Shared files never carry it, and saving from the editor cannot overwrite it:
  only the native folder window sets it.
- `ActionsState` holds the stores, one in-memory `RunLog` per Action, and the folders the user just picked.
- An Action that is running cannot be edited or deleted.

### 4.3 `consumer_groups`

`service.rs` turns `kui_kafka`'s group descriptions and offsets into UI models. `progress.rs` is pure: it turns
watermarks plus committed offsets into per-partition status and per-topic totals, tested without a broker. `lags`
is slower than `list` because it needs offsets for every group, so the UI loads it separately. Kafka's own
double-underscore topics are left out of lag, while ksqlDB-style single-underscore ones count because something
consumes them.

## 5. Files and secrets

All files are in the app config directory (`app_config_dir`).

| File | Holds | Notes |
|---|---|---|
| `clusters.json` | Saved clusters | Secret fields are in the **OS keychain** (service `io.github.tructn.kui`). If the keychain cannot be used, secrets stay in the file, readable by the owner only (0600), so KUI keeps working |
| `actions.json` | Saved Actions | No secrets |
| `function-projects.json` | Function folder per Action | Machine specific |
| `settings.json` | UI preferences | The Rust side does not interpret them; each UI store owns one key |

`json_file.rs` loads and saves these. A file that cannot be parsed is moved aside to `<name>.corrupt` so a bad
file never stops the app starting. Saves write a temp file next to the original and **rename** it over, so a
crash leaves the old file or the new one, never half. Files are created with owner-only permissions on Unix.

The keychain is behind a `SecretStore` trait (`get`, `set`, `delete`) with the OS implementation `Keychain`, so
tests use an in-memory fake. `Secrets` moves a cluster's secret fields, and any property named in
`kui_kafka::SECRET_PROPERTIES`, in and out as one keychain item per cluster id.

## 6. Shared modules

| File | Role |
|---|---|
| `state.rs` | `AppState`: the cluster store, a cache of `KafkaClients` per cluster, the task registry. `forget_clients` drops a cluster's clients after its settings change |
| `blocking.rs` | `run_blocking`: runs librdkafka work on the blocking pool |
| `tasks.rs` | `Tasks` and `CancelToken`: cancellable long jobs |
| `error.rs` | The single `Error`, serialized to a string. `From` impls fold in `kui_kafka`, `kui_actions` and `kui_dataviz` errors |
| `settings.rs` | `SettingsStore`: the JSON map behind `load_settings` and `save_setting` |
| `updates.rs` | In-app updates from GitHub releases (see below) |
| `json_file.rs` | Atomic JSON load and save |
| `file_name.rs` | `safe_stem`: turns a typed name into a safe file name (letters, digits, `-`, `_`; at most 80 characters) |
| `window_size.rs` | Sizes the window to 80% of the monitor's work area, then shows it |

**Updates.** Every release carries a `latest.json` manifest. Tauri's updater takes one manifest URL, and GitHub's
`releases/latest` only ever means the newest stable release, so `updates.rs` picks the channel itself: the newest
release that has a manifest, release candidates included only if the user opted in. The updater offers it only if
it is newer than the running version and checks the download's signature against the public key in
`tauri.conf.json`. Turning release candidates off never downgrades.

## 7. Limits and safety

| Limit | Value | Where |
|---|---|---|
| Messages per page | 1,000 | `messages/service.rs` |
| Displayed text per page | 32 MB | `codec.rs` (`PAGE_BYTE_BUDGET`) |
| Headers shown per message | 128, 256 KB total | `codec.rs` |
| Messages read by one search page | 50,000 or 5 s | `messages/service.rs` |
| Messages in one export | 100,000 | `MAX_EXPORT` |
| Messages read for one chart | 500,000 or 20 s | `MAX_CHART_MESSAGES`, `CHART_TIME_BUDGET` |
| Live tail flush | every 250 ms, up to 500 per batch | `TAIL_FLUSH_EVERY`, `TAIL_MAX_BATCH` |
| Generated records per run | 10,000,000, at most 1,000 per second | `generator/service.rs` |
| Chart image or CSV from the UI | 32 MB | `chart_export.rs` |

Security rules in force (see `docs/CODE_STANDARDS.md`):

- Browsing never sends a write. Delete, produce, copy and generate are explicit commands; internal topics
  (names starting `_`) are refused for writes and deletes **in Rust**, whatever the UI allowed.
- Message keys, values and headers are untrusted. The UI renders them as text, and exports guard against CSV
  formula injection.
- Credentials never go to logs, errors or `Debug` output. They go through `clusters/secrets.rs`.
- The Tauri capabilities in `crates/kui_desktop/capabilities/` and the content security policy in
  `tauri.conf.json` are guarded by tests (next section).

## 8. Testing

```bash
cargo test -p kui_desktop              # unit tests and security guards, no broker needed
docker compose up -d                   # a local broker
cargo test -p kui_desktop -- --ignored # integration tests (set KUI_TEST_BOOTSTRAP to use another broker)
```

| Suite | What it covers |
|---|---|
| Unit tests next to the code | Paging windows, codecs, export writers, templates, group progress, stores, update channel choice |
| `security_tests.rs` | Fails when a control is weakened: a loosened CSP, a broad Tauri permission, an HTML-injection sink added to the UI |
| `integration_tests.rs` | End to end against a real broker: browse, tail, export, produce, copy, generate, groups, charts. Ignored by default |

## 9. How to change things

| To... | Do this |
|---|---|
| Add a command | Add the function to the feature's `commands.rs`, its logic to `service.rs`, its types to `model.rs`, **and** the name to `generate_handler!` in `lib.rs`. Add `api.ts`, `queries.ts` and `types.ts` entries in `frontend/features/<name>/` in the same commit |
| Add a feature | New folder `features/<name>/` with `mod.rs`, `commands.rs`, `service.rs`, `model.rs`; register it in `features/mod.rs` and `lib.rs`. Do not import another feature |
| Add a long job | Take a task id from the UI, call `tasks.start(id)`, check `is_cancelled()` in the loop, report progress over a channel |
| Add a stored file | Use `json_file::load` and `save`, put the path in `lib.rs` `setup`, keep secrets out of it |
| Change an IPC type | Change `model.rs` and the frontend `types.ts` together |
| Add a Kafka call | Add it to `kui_kafka` first; the service only calls it. Wrap blocking calls in `run_blocking` |

Rules to keep: `callCommand` is the only way the UI reaches Rust, no `unwrap` or `expect` outside tests, batch
Kafka requests, bound everything sized by cluster data, and validate every IPC input in Rust.
