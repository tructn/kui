# The `kui_actions` crate, explained

This is the guide to `crates/kui_actions`: what it does, how it is built, and why it is built that way. It is
written so that **you don't need to know Rust**. Section 2 teaches the handful of Rust ideas the crate uses. If
you already know Rust, skip to section 3.

| If you want to... | Read |
|---|---|
| Understand the product idea in one minute | [1. The big picture](#1-the-big-picture) |
| Read the code without knowing Rust | [2. Rust in ten minutes](#2-rust-in-ten-minutes-just-what-this-crate-uses) |
| See how the pieces fit | [3. Architecture](#3-architecture) |
| Follow one message from Kafka to your function | [4. Life of a message](#4-the-life-of-one-message) |
| Understand the delivery guarantees | [6. Delivery guarantees](#6-delivery-guarantees-the-part-to-get-right) |
| Get the user-facing summary (flow, results, limits) | [16. Quick reference](#16-quick-reference-how-a-trigger-works) |
| Find a file | [9. Module reference](#9-module-reference) |
| Change or extend something | [13. How to change things](#13-how-to-change-things) |

Product context, the roadmap and open questions are in [section 17](#17-product-context-and-roadmap).

---

## 1. The big picture

KUI is a desktop Kafka viewer. **Actions** are its "run my code for every message" feature.

A developer is writing an AWS Lambda function that reacts to Kafka messages. Normally, testing it means
deploying it to AWS and reading logs. With an Action, KUI does the job of AWS locally:

1. KUI reads messages from a Kafka topic.
2. For each message, KUI calls the developer's function, which is running on their own machine, usually paused
   at a breakpoint in their IDE.
3. KUI shows what went in, what came out, and how long it took.

```mermaid
flowchart LR
    K[(Kafka topic)] -->|messages| A["kui_actions<br/>(this crate)"]
    A -->|"HTTP: one MSK event per message"| T["Lambda Test Tool<br/>(local, port 5050)"]
    T -->|"hands the event over"| F["Your function<br/>(running in your IDE)"]
    F -->|result or error| T
    T -->|response| A
    A -->|"remember the result;<br/>tell Kafka 'done up to here'"| K
    A --> H[("History<br/>last 500 per Action")]
```

Three names you will see everywhere:

- **Action**: a saved setup: "read topic `orders`, send each message to function `OrderProcessor`".
- **Executor**: *what* receives the messages. Today there is one kind, `LocalLambda`. The design leaves room for more.
- **Lambda Test Tool**: a small program from AWS that pretends to be the Lambda service on your laptop. KUI
  talks to it over plain HTTP. KUI never talks to AWS and never needs AWS credentials.

### What this crate is *not*

It is a **local debugging tool**, not a data pipeline. It runs only while KUI is open and only after the user
presses Start. It never retries, has no dead-letter queue, and keeps history only in memory. If a change makes
Actions look like production infrastructure, it is probably the wrong change.

---

## 2. Rust in ten minutes (just what this crate uses)

Rust is strict about two things: *who owns a value* and *which cases you have handled*. Almost everything odd-looking
in this crate is one of the ideas below.

### 2.1 Structs and enums

A `struct` is a record with named fields. An `enum` is "exactly one of these options", and each option can carry data.

```rust
pub struct Source { pub topic: String, pub group_id: String, pub start_from: StartFrom }

pub enum StartFrom { Latest, Earliest }          // one or the other

pub enum RunState {
    Stopped,
    Running,
    Failed { message: String },                  // this option carries a message
}
```

Think of an enum as a TypeScript discriminated union (`{ kind: "failed", message: string } | { kind: "stopped" }`).
The project's TypeScript mirrors these Rust types by hand in `frontend/features/actions/types.ts`.

### 2.2 `match`: handle every case, or it won't compile

```rust
match executor {
    Executor::LocalLambda(target) => lambda::validate::target(target),
}
```

`match` is a `switch` that the compiler checks. If someone adds `Executor::Http(..)` later, every `match` on
`Executor` stops compiling until it handles the new case. That is how this crate finds "every place to update"
for a new executor (see [section 13](#13-how-to-change-things)).

### 2.3 `Option` and `Result`: no nulls, no exceptions

- `Option<T>` is "a `T`, or nothing": `Some(value)` or `None`. A Kafka message with no key has `key: Option<Vec<u8>>`.
- `Result<T>` is "a `T`, or an error": `Ok(value)` or `Err(error)`. Functions that can fail return one. Nothing is thrown.
- The **`?` operator** means "if this failed, return the error from *my* function right now; otherwise give me
  the value". So `let url = validate::endpoint(text)?;` is a one-line early return on failure.
- `.map_err(...)` rewrites an error into a friendlier one. `.ok_or_else(|| ...)` turns an `Option` into a `Result`.
- The code never calls `unwrap()` or `expect()` (which crash on failure) outside tests. The lint config forbids it.

This crate's one error type is in `src/error.rs`: `Error::Kafka`, `Error::Io`, `Error::Msg(String)`.
`Error::msg("...")` builds the common "just a message" case. The text is shown to the user, so messages are written
to be actionable and **never quote message contents or file contents** (they could hold secrets).

### 2.4 Ownership and borrowing (what `&` means)

- `String` owns its text. `&str` is a read-only *borrow* of text someone else owns. Same for `Vec<T>` and `&[T]`.
- `&mut x` is a borrow you are allowed to change.
- `.clone()` makes a real copy. You'll see it where a value must live in two places (for example, into a background task).
- `'a` in `Runner<'a, S>` is a *lifetime*: "this struct borrows data that must outlive it". You can read it as
  "holds references to things owned elsewhere" and otherwise ignore it.

### 2.5 Traits: "anything that can do these things"

A `trait` is an interface. The most important one here:

```rust
pub trait MessageSource {
    fn poll(&self, timeout: Duration) -> Option<Result<Record>>;
    fn set_paused(&self, paused: bool) -> Result<()>;
    fn commit(&self, offsets: &NextOffsets, mode: CommitMode) -> Result<()>;
}
```

The run loop is written against `MessageSource`, not against Kafka. Production plugs in a real Kafka consumer; tests
plug in a scripted fake. `fn run<S: MessageSource + ?Sized>(source: &S, ...)` reads as "works with any source type `S`".

### 2.6 Closures and "boxed" functions

`|record| record.partition` is an anonymous function (a lambda). A struct field that holds one has an ugly type:

```rust
pub build: Box<dyn Fn(&Record) -> Result<Vec<u8>, String> + Send + Sync>,
pub invoke: Arc<dyn Fn(Vec<u8>) -> Invocation + Send + Sync>,
```

Read `Box<dyn Fn(A) -> B>` as "a function from A to B, stored on the heap". `Send + Sync` means "safe to use from
several threads". `Arc` is a shared, reference-counted pointer (clone it to share, and the data is freed when the
last holder is done). This is the **`Plan`** idea: the run loop holds two plain functions and has no idea they talk to Lambda.

### 2.7 Threads, `Mutex`, channels, and async

- **`Mutex<T>`** guards data shared between threads: you `lock()` it, change the data, and the lock releases at
  end of scope. `RunLog` wraps its state in one. The helper `kui_kafka::lock(&mutex)` locks without crashing if
  another thread panicked.
- **Channel** (`mpsc`): a one-way queue between threads. The run loop creates one; each finished invocation sends
  its result into it, and the loop reads results out.
- **`async` / `await`**: functions that can *wait* (for the network) without blocking a thread. An `async fn`
  returns a *future*. Nothing happens until it is awaited or handed to a runtime. This crate uses **tokio**
  as that runtime. `Invocation` is literally `Pin<Box<dyn Future<Output = Outcome> + Send>>`: "a boxed future that
  eventually produces an `Outcome`". You can read it as "a pending call to the function".
- The split to remember: **the run loop is a plain thread** (it blocks polling Kafka), and **each function call is
  an async task** on tokio.

### 2.8 Attributes and modules

- `#[derive(Debug, Clone, Serialize)]` auto-generates code (printing, copying, JSON conversion).
- `#[serde(rename_all = "camelCase")]` makes the JSON use `camelCase` keys, which is what the TypeScript side expects.
- `#[serde(tag = "kind")]` turns an enum into the `{ "kind": "...", ... }` shape.
- `pub` means "visible outside this file/module"; everything else is private.
- `mod x;` declares a file; `pub use x::Y;` re-exports `Y` so callers write `run::Plan` and don't need `run::plan::Plan`.
- `#[cfg(test)]` code exists only when running tests. Each file ends with a `mod tests` block.

---

## 3. Architecture

### 3.1 Where the crate sits

```mermaid
flowchart TB
    UI["Frontend (React)<br/>frontend/features/actions"] -->|callCommand| CMD
    subgraph desktop["kui_desktop (Tauri app)"]
        CMD["commands.rs<br/>thin, one per UI action"] --> SVC["service.rs / service/run.rs / service/function.rs<br/>app logic, no Tauri types"]
        SVC --> STORE["ActionStore, ProjectStore<br/>actions.json, function-projects.json"]
        SVC --> STATE["ActionsState<br/>one RunLog per Action"]
    end
    SVC ==>|"calls"| CRATE
    subgraph CRATE["kui_actions (this crate, no Tauri)"]
        direction TB
        EX[executor]:::hub
        EX --> LAMBDA[lambda]
        EX --> RUN[run]
        RUN --> KAFKA[kafka]
        LAMBDA --> PAYLOAD[payload]
        FUNC[function]
        SHARE[share]
        VAL[validate]
        MODEL[model]
    end
    KAFKA --> KK["kui_kafka<br/>(shared Kafka layer)"]
    classDef hub fill:#eef,stroke:#66c
```

The crate follows the project rule "commands adapt IPC, services hold logic, models are data". `kui_actions` is
the *logic* layer for Actions and contains **no Tauri code**. The desktop app owns persistence (files on disk),
which Action is running, and the thread that drives a run.

### 3.2 The five ideas that shape everything

| Idea | What it means | Where you see it |
|---|---|---|
| **Plan** | A run is described by two functions (build the request, make the call) plus a few numbers. The loop never knows it's calling Lambda. | `run/plan.rs`, built by `lambda/plan.rs` |
| **`MessageSource`** | The loop reads and commits through a trait, so tests need no broker. | `run/source.rs`, real impl in `kafka.rs` |
| **Commit after finish** | A message is marked done in Kafka only after its call ends. | `run/scheduler.rs`, `run/runner.rs` |
| **Bounded everything** | Buffer 256 messages, history 500 rows, bodies 16 KB, files 1 MB. A hostile topic can't exhaust memory. | constants across `run/` and `fs.rs` |
| **User files are untrusted** | Config files are size-limited, symlink-checked and written atomically. | `fs.rs`, `function/setup.rs` |

### 3.3 Dependencies

`kui_kafka` (shared Kafka client), `rdkafka` (**only** `kafka.rs` touches it), `serde`/`serde_json` (JSON),
`reqwest` + `rustls` (HTTP, no AWS SDK), `tokio` (async), `base64`, `chrono` (timestamps), `thiserror` (the error
type). `serde_json` uses `preserve_order` so Set up keeps the order of keys in the user's launch file.

---

## 4. The life of one message

This is the main path. Numbers match the code that runs.

```mermaid
sequenceDiagram
    autonumber
    participant UI as UI (Start button)
    participant D as kui_desktop service/run.rs
    participant C as kui_actions
    participant K as Kafka
    participant T as Lambda Test Tool
    participant F as Your function

    UI->>D: start_action(id)
    D->>C: log.begin() (state: Starting)
    D->>C: executor::check_target (GET /lambda-runtime-api/healthcheck)
    C->>T: health check
    T-->>C: "health"
    D->>C: executor::plan (build the Plan)
    D->>C: kafka::subscribe (join group, check topic exists)
    D->>D: spawn thread "kui-action" running run::run
    loop every ~50 ms until Stop
        C->>K: poll(50ms)
        K-->>C: Record (or nothing)
        Note over C: Scheduler decides what may start
        C->>T: POST /2015-03-31/functions/{name}/invocations (MSK event)
        F->>T: GET next event
        T-->>F: event
        F-->>T: result or error
        T-->>C: HTTP response
        Note over C: map to Outcome, add to history
        C->>K: commit offset+1 (async)
    end
    UI->>D: stop_action(id)
    C->>C: wait up to stop_grace, then commit (sync)
    D->>C: log.finish → Stopped
```

Step by step, with the file that does each part:

1. **Start** (`kui_desktop/.../service/run.rs::start`). `log.begin()` refuses if this Action is already active
   ("This action is already running") and resets counters. State becomes `Starting`.
2. **Check the target** (`executor::check_target` → `lambda::check_target` → `probe`). Sends `GET
   /lambda-runtime-api/healthcheck`. A real Test Tool answers `200` with body `health`. If not, Start **fails with
   advice** instead of filling history with "not running" rows.
3. **Build the plan** (`executor::plan` → `lambda::plan`). Validates the endpoint, builds the HTTP client and the
   invoke URL once, and packs it all into a `Plan` (see [section 5](#5-the-run-engine-in-detail)).
4. **Subscribe** (`kafka::subscribe`). Creates a consumer in the Action's group, sets
   `auto.offset.reset` from `startFrom`, checks the topic really exists, and subscribes. This blocks, so
   the desktop runs it through `run_blocking`.
5. **Run** (`run::run`). A dedicated OS thread named `kui-action` runs the loop until cancelled or an error.
6. **For each record** the loop pushes it into the `Scheduler`, which releases it only when its partition is free
   and a concurrency slot is open.
7. **Build the request** (`payload::build` → `msk_event`): the record becomes an AWS MSK event (JSON).
8. **Invoke** (`lambda::invoke`): `POST` with header `X-Amz-Invocation-Type: RequestResponse` and the configured timeout.
9. **Map the answer** (`lambda::response::read_response` or `transport_error`) to an `Outcome` with a status.
10. **Record** (`RunLog::record`): updates counters and appends a history row.
11. **Commit** (`Runner::collect` → `source.commit(.., Async)`): tells Kafka "I'm done up to offset+1".
12. **Stop**: loop exits, state becomes `Stopping`, it waits for in-flight calls, commits once more (`Sync`).
    The desktop then drops the consumer (leaving the group) **before** `log.finish` reports `Stopped`, so a
    quick restart can't race the old group member.

### 4.1 The second way in: "Send one message"

From the message table, a user can send a single message to an Action. The UI reaches Rust through the Tauri
command `send_to_action`, and Rust then calls the Test Tool over HTTP exactly as the stream does (see
[16.2](#162-trigger-one-message-from-a-topic) for the end-to-end flow). This path is
`run::send_one`, and it differs on purpose:

| | Stream (Start) | Send one |
|---|---|---|
| Joins the consumer group | yes | **no** |
| Commits offsets | yes | **no** |
| Finds the message | by polling | `kafka::fetch(topic, partition, offset)` |
| State shown | `Running` | `Debugging` |
| Timeout | the Action's | **15 min** (`for_one_message`), so a debugger pause doesn't cut it off |
| Concurrency | the Action's | 1 |
| Cancel | stops the loop | drops the in-flight HTTP request and **records nothing** |

`fetch` uses a throwaway group id `kui-action-send` and reads one record by position, so a running Action's
progress is untouched. The desktop stops a running stream first and waits (up to ~10 s) for it to leave the group.

---

## 5. The run engine in detail

Files: `crates/kui_actions/src/run/`.

### 5.1 `Plan`: what the loop is told to do

```rust
pub struct Plan {
    pub target: String,              // name shown in history, e.g. "OrderProcessor"
    pub concurrency: usize,          // how many calls at once
    pub stop_grace: Duration,        // how long Stop waits for running calls
    pub build: BuildPayload,         // Record -> request bytes (or "can't be sent")
    pub invoke: Arc<dyn Fn(Vec<u8>) -> Invocation>,  // bytes -> pending call
    pub stop_on_retryable: bool,     // stop (without committing) on a "no answer"
}
```

`Plan::prepare(record)` calls `build`, then `invoke`. If `build` fails (for example "not JSON"), the message becomes a
**failed row without ever being sent**, and it is still committed in order so it never blocks the topic.

### 5.2 `Outcome`: what a call came back with

```rust
pub struct Outcome {
    pub status: ExecutionStatus,     // Succeeded | FunctionError | Failed | TimedOut
    pub response: Option<Vec<u8>>,
    pub error: Option<String>,
    pub retryable: bool,
}
```

`retryable` is the important flag. It is `true` only when **nothing handled the message for a reason that might clear
up**: endpoint down, function not running yet, or no answer in time. A payload the target rejects is *not*
retryable, because sending it again would fail the same way. Two constructors make this explicit:
`Outcome::failed(..)` (not retryable) and `Outcome::unanswered(status, ..)` (retryable).

### 5.3 `Scheduler`: who may run now

The `Scheduler` is a pure data structure (no threads, no I/O), which is why it is easy to test. It holds:

- `queues`: one waiting line (`VecDeque`) of fetched records **per partition**.
- `busy`: the set of partitions with a call in progress.
- `finished`: for each (topic, partition), the next offset to commit.
- `buffered`: how many records are waiting in the queues.

The rules:

1. A partition runs **at most one** record at a time → order within a partition is preserved.
2. Never more than `concurrency` partitions busy at once (clamped to at least 1).
3. `take_ready()` pops the next record of every free partition, until the concurrency limit is hit, and marks them busy.
4. `finish(record)` frees the partition and stores `offset + 1` to commit.
5. `abandon(record)` frees the partition but stores **no** commit, so the message is re-sent next Start.
6. `is_full()` is true at `BUFFER_LIMIT = 256` waiting records.

**Worked example.** Two partitions, `concurrency = 2`, records arrive `p0:o0, p1:o0, p0:o1, p1:o1`:

```text
push all four          queues: p0=[o0,o1]  p1=[o0,o1]   busy={}
take_ready()           starts p0:o0 and p1:o0           busy={p0,p1}
take_ready() again     nothing (both partitions busy)
p1:o0 finishes         busy={p0}   finished={p1→1}
take_ready()           starts p1:o1                     busy={p0,p1}
p0:o0 finishes         finished={p0→1, p1→1}  → commit "p0 next=1, p1 next=1"
```

Because `finish` only ever records the offset of a message that **just completed**, and a partition has only one in
flight, a commit can never skip over a message that hasn't run.

### 5.4 `Runner`: the loop

`run::run(source, plan, log, runtime, is_cancelled)` is the entry point. It must be called from its own thread,
since it blocks. In plain words:

```text
set state Running
loop:
    if cancelled → break
    collect(): read finished results from the channel, record them in history,
               then commit their offsets (async)
    if a halt reason was set → break with that error
    dispatch(): ask the Scheduler what may start; start each (spawn on tokio)
    throttle(): pause Kafka fetching if 256+ records are waiting; resume when fewer
    poll Kafka for up to 50 ms; push any record into the Scheduler
                                     (a Kafka error ends the loop with that error)
set state Stopping
drain(): wait (up to stop_grace) for running calls, recording results
commit(): final SYNC commit of everything finished
return the loop's result
```

Notes that are easy to miss:

- **Why a channel?** Each call runs on tokio and sends its finished `Finished` value back through an `mpsc`
  channel. The loop thread is the only one that touches the `Scheduler` and the commit list, so there is no
  locking on them.
- **Backpressure.** `throttle` pauses the consumer when 256 messages are buffered. A slow function therefore slows
  the Action down instead of filling memory. It never freezes the UI.
- **Commit modes.** While running, commits are `Async` (fast, fire and forget). The last commit on Stop is `Sync`
  (waits for the broker) so progress is saved before the consumer leaves the group.
- **Failed commit is ignored on purpose** (`let _ = ...`). If a rebalance took the partition away, its new
  owner re-runs those messages, which at-least-once allows.
- **Messages fetched but not started** when Stop happens are dropped and **not committed**, so the next Start reads them again.
- **Calls still running after `stop_grace`** are not recorded and not committed, so they run again next Start.

### 5.5 `RunLog`: status and history

One `RunLog` exists per Action, shared between the run thread (writes) and the UI commands (reads), so its state sits
behind a `Mutex`.

- **`RunStatus`**: `state`, `processed`, `failed`, `in_flight`, `started_at`. `failed` counts every row whose status is not `Succeeded`.
- **History**: up to `HISTORY_LIMIT = 500` rows (`VecDeque`; the oldest is dropped when a new one pushes it over).
  Each row is an `ExecutionDetail`; the list view returns `ExecutionSummary` (no bodies), newest first, and the detail
  view returns the bodies.
- **Bodies** are cut to `BODY_LIMIT = 16 KiB` and flagged `truncated`. This only affects *display*: the real payload
  sent to the function is never truncated.
- **Key preview**: the message key shown in the grid is cut to 120 characters.
- **`begin()`** is the guard that stops two runs at once. **`finish(result)`** turns `Ok` into `Stopped` and `Err` into `Failed { message }`.
- History survives Stop but is lost when KUI quits.

### 5.6 The run-state machine

```mermaid
stateDiagram-v2
    [*] --> Stopped
    Stopped --> Starting: Start
    Failed --> Starting: Start
    Starting --> Running: consumer subscribed
    Starting --> Failed: check, plan or subscribe error
    Running --> Stopping: Stop or loop ends
    Stopping --> Stopped: finish ok
    Stopping --> Failed: finish with error
    Starting --> Debugging: send one message
    Debugging --> Stopped: finish, errors go to the caller
```

`is_active()` is true for `Starting`, `Running`, `Debugging` and `Stopping`. The desktop uses it to refuse editing or
deleting an Action while it is active.

---

## 6. Delivery guarantees (the part to get right)

**At-least-once, in order per partition, with no retries.** Here is what that means in practice.

| Event | What happens to the message |
|---|---|
| Call succeeds | Recorded, committed. |
| Function throws | Recorded as *function error*, **committed** (the developer saw it). |
| Target rejects payload (HTTP 400/413) | Recorded as *failed*, committed. |
| Payload can't be built | Recorded as *failed* (no request), committed. |
| No answer (timeout / endpoint down) | Recorded, **committed (skipped)** by default. |
| No answer, with `stop_on_retryable` | Recorded, **not committed**, loop stops with a message naming partition and offset. Next Start sends it again. |
| Stop with calls still running | Waits up to `stop_grace`; unfinished ones are not committed → run again. |
| KUI crashes after a call but before commit | Run again on next Start (this is the "at-least-once" duplicate). |
| Rebalance takes a partition | Commit fails silently; the new owner re-runs uncommitted messages. |

Consequences for people writing handlers: **handlers must tolerate duplicates**.

### "Debug mode" and `stop_on_retryable`

The runner fully supports stopping at the first unanswered message and leaving it uncommitted, which is useful when
"no answer" really means "I'm paused at a breakpoint". It is tested (`debugging_stops_at_an_unanswered_message...`).
**But `lambda::plan` currently sets `stop_on_retryable: false`, and `Action`/`LambdaTarget` have no field to turn it
on**, so the app does not use it today. Treat it as a ready mechanism awaiting a setting.

### Stop timing

`stop_grace = min(timeout, 3 s) + 0.5 s`, so Stop returns in at most about **3.5 seconds**, even if your function is
paused at a breakpoint (that message just isn't committed and runs again next time).

---

## 7. The Lambda executor in detail

Files: `crates/kui_actions/src/lambda/`.

### 7.1 Talking to the Test Tool

The AWS Lambda "Invoke" API is one HTTP call:

```text
POST {endpoint}/2015-03-31/functions/{functionName}/invocations
X-Amz-Invocation-Type: RequestResponse
Content-Type: application/json

<MSK event JSON>
```

The Test Tool doesn't check AWS request signatures, so plain `reqwest` is enough. **No AWS SDK, no credentials.**
`client.rs` builds that HTTP client with a `KUI/<version>` user agent and **redirects disabled**, so a hostile endpoint
can't bounce KUI elsewhere.

The Test Tool keeps one **queue per function name**. Your function asks the Test Tool for events using the
`AWS_LAMBDA_RUNTIME_API` environment variable, whose value ends in `/<functionName>`. The name is therefore the only
link between KUI and your function. A wrong name doesn't error immediately: the event waits in a queue nobody reads and
you eventually get a **timeout**. The timeout message says exactly this. The health check can't catch it, since the Test Tool
accepts any name.

### 7.2 Turning the HTTP answer into a result (`response.rs`, `invoke.rs`)

| What came back | `status` | `retryable` | Error text |
|---|---|---|---|
| HTTP 2xx, no function-error header | `Succeeded` | no | none |
| HTTP 2xx **with** `X-Amz-Function-Error` | `FunctionError` | no | `errorType: errorMessage` from the body |
| HTTP 400 or 413 | `Failed` | no | "The Lambda Test Tool rejected the payload" (+ its message) |
| Other HTTP status | `Failed` | no | "answered HTTP n" (+ its message) |
| Request timed out | `TimedOut` | **yes** | "No response within Ns" + the function-name hint |
| Connection refused | `Failed` | **yes** | "Nothing is listening at host:port. Start it with `dotnet lambda-test-tool start ...`" |
| Any other network error | `Failed` | **yes** | "The request to the Lambda Test Tool failed: ..." (URL stripped) |

`function_error_text` reads the standard Lambda error body (`errorType`, `errorMessage`) and falls back to "The
function threw an error".

### 7.3 Health check (`probe.rs`)

`GET /lambda-runtime-api/healthcheck`, expecting `200` and body `health`. It results in `EndpointCheck::Ready`,
`NotRunning` (nothing listening) or `Unexpected` (something else answers). KUI deliberately does **not** probe by
invoking a function, because the Test Tool would queue that event and hang waiting for a consumer. The timeout is 5 s.

### 7.4 Validation (`lambda/validate.rs`)

| Field | Rule |
|---|---|
| `endpoint` | `http`/`https`, has a host, **path is only `/`**, no query, no fragment, no user:password |
| `functionName` | 1–140 chars, only letters, digits, `-` `_` `.` `:` (so it can't escape the URL path) |
| `timeoutSecs` | 1–900 (Lambda's own 15 min limit) |
| `concurrency` | 1–8 |

Saved Actions from older versions (with extra fields such as `runtime: "sam"`) still load, because serde ignores unknown fields.

### 7.5 The MSK event (`payload/msk.rs`)

KUI turns each Kafka record into the event AWS delivers to an MSK-triggered Lambda, holding one record:

```json
{
  "eventSource": "aws:kafka",
  "eventSourceArn": "arn:aws:kafka:local:000000000000:cluster/kui/<cluster-id>",
  "bootstrapServers": "localhost:9092",
  "records": {
    "demo.orders-2": [{
      "topic": "demo.orders", "partition": 2, "offset": 15,
      "timestamp": 1764316800000, "timestampType": "CREATE_TIME",
      "key": "b3JkZXItMQ==", "value": "eyJhIjoxfQ==",
      "headers": [{ "traceId": [104, 105] }]
    }]
  }
}
```

Details that matter (each has a test):

- `key` and `value` are **base64**, and **left out** (not `null`) when empty, like AWS.
- Any bytes work, including binary (a `0xff 0x00` value becomes `/wA=`). Nothing needs to be JSON.
- Header values are arrays of **signed** bytes (`é` → `[-61, -87]`), because AWS's Java poller writes them that way
  and the .NET event type reads `sbyte[]`.
- `timestampType` is `CREATE_TIME`, `LOG_APPEND_TIME` or `NO_TIMESTAMP_TYPE`.
- The ARN is **deliberately fake** (account `000000000000`) so nobody mistakes it for a deployed cluster.
- A golden file (`tests/fixtures/msk-event.json`) is shared with the example .NET function's own test, so KUI's output
  is checked against AWS's real `KafkaEvent` type.

---

## 8. The Kafka side (`kafka.rs`)

The **only** file that uses `rdkafka` directly.

- `subscribe(cluster, source)`: makes a consumer in the Action's group (id trimmed) with `client.id = kui-action` and
  `auto.offset.reset` = `latest` or `earliest`, **checks the topic exists** (clear error otherwise), then subscribes.
  `startFrom` only matters for a group with **no committed offsets**. A group that already has offsets always resumes
  from them. That is why Stop then Start continues where it left off.
- `fetch(cluster, topic, partition, offset)`: one message by position, as described in [4.1](#41-the-second-way-in-send-one-message).
- `impl MessageSource for KafkaConsumer`: `poll` converts a Kafka message into an owned `Record` (a `PartitionEOF` is
  "nothing arrived", not an error); `set_paused` pauses/resumes the current assignment; `commit` builds a topic-partition list
  of "next offset to read" values and commits it.
- **`Record`** (`record.rs`) is the crate's own owned copy of a message (topic, partition, offset, timestamp, key,
  value, headers), so it can wait in a queue without borrowing from the consumer.

---

## 9. Module reference

```text
crates/kui_actions/src/
├── lib.rs            module list; re-exports Error, Result, Record
├── error.rs          the one Error type (Kafka | Io | Msg)
├── record.rs         Record: an owned Kafka message
├── model/            data that crosses to the UI and is saved to actions.json
│   ├── action.rs       Action, Source, StartFrom, Executor, LambdaTarget
│   ├── execution.rs    RunState, RunStatus, ExecutionStatus, ExecutionSummary/Detail, Body
│   ├── endpoint.rs     EndpointCheck, TestToolStart
│   └── function.rs     FunctionProject, Language, PickedFolder, ProjectView, SetupResult
├── validate.rs       checks an Action (name, topic, group) then asks the executor to validate itself
├── executor.rs       the extension point: validate / check_target / plan / for_one_message
├── payload/          Record → request body
│   └── msk.rs          the MSK event
├── lambda/           everything about calling a Lambda Test Tool
│   ├── plan.rs         LambdaTarget + cluster → Plan; check_target
│   ├── client.rs       HTTP client, URL building, "not running" message
│   ├── invoke.rs       the POST and its transport errors
│   ├── response.rs     HTTP answer → Outcome
│   ├── probe.rs        health check
│   ├── validate.rs     endpoint / name / limit rules
│   └── runtime.rs      constants: label and the start command
├── run/              the engine
│   ├── plan.rs         Plan, Outcome
│   ├── source.rs       MessageSource trait, CommitMode, NextOffsets
│   ├── scheduler.rs    ordering, concurrency, backpressure, commit bookkeeping
│   ├── runner.rs       the loop (run)
│   ├── single.rs       send_one
│   ├── log.rs          RunLog (status + history)
│   └── body.rs         cutting bodies and previews for display
├── kafka.rs          the Kafka consumer side (subscribe, fetch, MessageSource impl)
├── function/         link and set up the user's own function project
│   ├── detect.rs       what language/handler/name is in this folder?
│   ├── setup.rs        write AWS_LAMBDA_RUNTIME_API into the IDE launch config
│   ├── launch.rs       the variable's value, handler rules, node/python runtime scripts
│   ├── dotnet.rs       read .csproj, find handlers, build the dotnet launch command
│   ├── test_tool.rs    start/stop the Test Tool process
│   ├── jsonc.rs        parse JSON-with-comments
│   ├── host.rs         "the machine we're on" (Windows? home folder?)
│   └── runtime/        node.mjs, python.py: tiny Lambda runtime clients
├── share.rs          export/import of Actions between teammates
└── fs.rs             bounded reads and atomic writes
```

Tests live next to the code (`mod tests`), plus `crates/kui_actions/tests/` (see [section 12](#12-testing)).

---

## 10. Linking and setting up the user's function (`function/`)

Separate from running, this part helps the developer **point their function at the Action**. The big rule:
**KUI never starts or stops the user's function.** The developer runs it from their IDE (so breakpoints work). The only
process KUI ever starts is the Lambda Test Tool itself, and only for a .NET function when nothing answers yet.

### 10.1 Why `AWS_LAMBDA_RUNTIME_API`?

Every AWS runtime client reads that environment variable and asks `http://$AWS_LAMBDA_RUNTIME_API/2018-06-01/runtime/invocation/next`
for its next event. If it is set to `localhost:5050/OrderProcessor`, the Test Tool hands that process the events
KUI sent to `OrderProcessor`. `launch::runtime_api` builds exactly `host:port/function` (no scheme). The address
**must be this machine over plain `http`**, because the function hands every event's result to that address:
`local_address` rejects other hosts and `https`.

Rust is the exception: `lambda_runtime` parses the variable as a URL and needs the `http://` prefix, plus three
variables Lambda always sets (`AWS_LAMBDA_FUNCTION_NAME`, `..._MEMORY_SIZE`, `..._VERSION`). `launch::env` adds them.

### 10.2 `detect`: what is in this folder?

The user picks a folder in a native window. `detect(picked)` works out:

1. **Where the function is.** The folder itself; else the `CodeUri` of a SAM `template.yaml` in it (it must resolve
   *inside* the picked folder, so `../..` can't escape); else a bounded search below it (depth 3, at most 2000 folders,
   skipping `node_modules`, `target`, `bin`, `obj`, `venv`, `dist`, `build`, dot-folders). Zero hits or several hits is an error
   that says what to do.
2. **The language**, by marker file: `.csproj`/`.fsproj` → .NET, `go.mod` → Go, `Cargo.toml` → Rust, `package.json` → Node,
   `requirements.txt`/`pyproject.toml`/`lambda_function.py`/`app.py` → Python.
3. **The handler** (the entry-point name), best effort: from `template.yaml`, else conventional files (`index.mjs` →
   `index.handler`, `lambda_function.py` → `lambda_function.lambda_handler`), else for .NET a scan of the C# source for a
   method taking `ILambdaContext` or marked `[LambdaFunction]`. Go and Rust need none; a .NET *executable* project needs none.
   The user can correct a wrong guess.
4. **A suggested function name**: the logical ID of the first function in the nearest `template.yaml` (looking up to 4 folders up),
   else the folder name, filtered to legal characters.

Why text scanning instead of real parsers (YAML, C#)? A deliberate trade-off: the inputs are very regular, it adds no
dependency, and a wrong guess is cheap because the user can edit it.

### 10.3 `set_up`: write the launch config

The **Set up** button writes the variable into the IDE's launch file so pressing F5 connects to the right queue:

| Language | File | Written |
|---|---|---|
| .NET | `Properties/launchSettings.json` | a `profiles` entry |
| Node, Python, Go, Rust | `.vscode/launch.json` | a `configurations` entry |

Behaviour:

- If **any existing profile already sets** `AWS_LAMBDA_RUNTIME_API`, those are **updated in place** and nothing else in
  them changes. Only when none does, a new profile named `KUI <function>` is added. Running Set up again updates rather than duplicates.
- The file is parsed as **JSON with comments and trailing commas** (`jsonc.rs`), since VS Code's own template has comments. It is rewritten as plain JSON, so comments are lost. Key order is kept.
- If the file is invalid, the error gives **line and column only** (never the offending text, which might be sensitive) and the file is left untouched.
- **Symlink protection** (`inside_project`): a cloned repo could ship `launch.json` or its folder as a symlink pointing to a
  file elsewhere. Following it would let Set up overwrite any file the user can write. Set up refuses unless the target resolves inside the project.
- **If the write fails** (read-only checkout, Windows folder protection, an IDE locking the file), it returns
  `SetupResult::Manual` containing the **full new file text** for the user to paste.
- The .NET class-library profile runs the handler through the Test Tool's bundled runtime shim, so it needs the Test Tool installed
  (`dotnet tool install -g Amazon.Lambda.TestTool`) and fills in the installed version's path.
- Node and Python have no AWS runtime client that works with a path in the address, so KUI ships its own tiny ones
  (`runtime/node.mjs`, `runtime/python.py`) and passes them inline (`node --eval`, `python -c`), installing nothing into the project.

### 10.4 `test_tool`: starting and stopping the Test Tool

`start_test_tool(endpoint, host, state_dir)`:

1. Only a **local** endpoint is allowed.
2. A global lock (`STARTING`) serializes starts, so two linked folders can't both start one.
3. If the health check already says `Ready` → `AlreadyRunning`. If something *else* answers → error.
4. Otherwise find `~/.dotnet/tools/dotnet-lambda-test-tool` (it runs the launcher directly, because apps opened from the
   Dock or Start menu don't inherit the shell's `PATH`), spawn it with **fixed arguments and no shell**, output discarded,
   in its own process group (so Ctrl+C on `tauri dev` doesn't kill it), and record its process id in
   `lambda-test-tool-<port>.pid`.
5. Wait up to 30 s for the health check, failing fast if the process exits.
6. It is **left running** when KUI closes, because the IDE debugging your function still talks to it.

`stop_test_tool` only acts when the port answers as a real Test Tool, kills the recorded pid and whatever is listening on
that port (via `lsof` on Unix, `netstat` on Windows), and rejects pid 0 and 1.

---

## 11. Sharing and safe file handling

### 11.1 `share.rs`: exporting and importing Actions

Teammates can pass Action setups around as a file:

```json
{ "format": "kui.actions", "version": 1, "actions": [ { "name": "...", "source": {...}, "executor": {...} } ] }
```

- The export **leaves out** the Action's `id` and `clusterId` (they only make sense on one machine). An import lands on
  whichever cluster the user is viewing, as new Actions.
- The function folder is **never** in the file: it lives in a separate `function-projects.json` on the desktop side.
- `parse` is forgiving: it accepts the bundle, a bare list (such as KUI's own `actions.json`), or a single hand-written Action.
- Limits: file at most 1 MiB, at most 200 Actions, and a `version` newer than 1 is refused with "Update KUI to import it".
- Errors say "Action 3 in the file is missing `topic`" and avoid echoing values (serde often quotes them).
- Importing is all-or-nothing in the desktop store.

### 11.2 `fs.rs`: two helpers the rest relies on

- `read_bounded(path, limit)`: reads at most `limit + 1` bytes and refuses larger files **without loading them**. Used for
  project files (1 MiB), so a huge file picked by mistake can't hang the app. Errors name the file, never its content.
- `write_atomic(path, text)`: writes `path.kui-tmp` then renames it over the target, so a reader never sees a half-written file. Extras:
  - `create_new` won't write through a pre-planted symlink at the temp path.
  - On **Windows**, the rename is retried (50/100/250/500 ms) because antivirus or an IDE watcher can briefly lock the file.
  - If it stays locked (Visual Studio holds `launchSettings.json`), it **overwrites in place**, but only after proving the open handle
    is a regular file (on Unix: same inode as `lstat` saw, and link count 1, to defeat symlink swaps and hard links).

---

## 12. Testing

`cargo test -p kui_actions` runs everything not marked `#[ignore]`. The design makes most behaviour testable without
Kafka or AWS:

| Layer | How it's tested |
|---|---|
| Run loop | A scripted `FakeSource` + a fake `Plan.invoke`. Tests assert ordering, one-per-partition, backpressure at 256, commit values, and halting. |
| Scheduler | Plain unit tests: no threads. |
| HTTP (`invoke`, `probe`) | `lambda/test_server.rs` is a tiny in-process TCP server that replies once; `closed_endpoint` and `silent_endpoint` simulate "refused" and "never answers". |
| MSK event | Exact-JSON comparisons plus the shared golden file. |
| Files (`detect`, `setup`, `fs`) | `test_dir.rs`: a temp folder removed on drop; includes **symlink-escape** tests (Unix). |
| Security-sensitive messages | Tests assert errors name a field or line but don't echo secret-bearing content. |

Integration tests in `crates/kui_actions/tests/` need the outside world and are `#[ignore]`d by default:

| File | Needs | Run |
|---|---|---|
| `run_against_kafka.rs` | a broker (`bun run kafka:up`) | `cargo test -p kui_actions -- --ignored` |
| `invoke_test_tool.rs` | the Test Tool and the example function running | `cargo test -p kui_actions --test invoke_test_tool -- --ignored` |
| `function_example.rs` | the `examples/` folder beside the repo | runs normally if present |

Before calling work done: `bun run lint` and `bun run test` (project rule).

---

## 13. How to change things

### Add a new executor (for example, HTTP)

The design is *open for extension*: add data, let the compiler find the rest.

1. Add a variant to `Executor` in `model/action.rs` (with its config struct). Mirror it in
   `frontend/features/actions/types.ts` **in the same commit**.
2. Create a module (like `lambda/`) with: validation, a function returning a `Plan`, and the HTTP/IO call that
   returns an `Outcome`. Decide per error which are `retryable`.
3. Compile. Every `match` on `Executor` now fails to build. The ones to fill in are in `executor.rs`
   (`validate`, `check_target`, `plan`, `for_one_message`) and `function::lambda_target`.
4. Add the commands/UI as data on the desktop side. The run loop, history, scheduler and commits **need no changes**.

### Change the request payload

Edit `payload/msk.rs`. Keep `tests/fixtures/msk-event.json` and its .NET twin in sync. The test
`matches_the_example_projects_event_fixture` will tell you.

### Add a language for "Link function"

Add a `Language` variant, then follow the compiler: `detect::language_of`, `default handler`, `launch::needs_handler`,
`launch::env`, `setup::config_file` and its merge branch.

### Change a limit

Constants are named where they apply: `BUFFER_LIMIT` (scheduler), `HISTORY_LIMIT`/`BODY_LIMIT` (run), `MAX_TIMEOUT_SECS`
/`MAX_CONCURRENCY`/`MAX_FUNCTION_NAME` (lambda/validate), `MAX_STOP_WAIT` (lambda/plan), `MAX_ACTIONS`/`MAX_FILE_BYTES` (share).
Remember the UI mirrors some limits, and `docs/CODE_STANDARDS.md` requires everything sized by cluster data to stay bounded.

### Rules to keep (from `docs/CODE_STANDARDS.md`)

No `unwrap`/`expect` outside tests; errors never quote secrets or file contents; nothing from a Kafka message may ever become a
command, path or URL; local processes start only from an explicit button with fixed arguments and no shell; blocking Kafka calls
go through `run_blocking` (in the desktop app); model types change together with `frontend/features/actions/types.ts`.

---

## 14. Security summary

| Threat | Defence |
|---|---|
| A message tries to run code or build a path/URL | Messages only become base64 inside a JSON body; nothing is executed or interpolated. |
| Malicious endpoint or redirect | Strict URL validation, no credentials in URLs, redirects disabled. |
| Function name escapes the URL path | Character allow-list (`a-zA-Z0-9 - _ . :`). |
| "Set up" writes outside the project via a symlink | Resolved-path check, `create_new` temp file, handle-based checks on in-place writes. |
| Handler used as a command-line option or injection | `handler()` allows a small character set and refuses a leading `-`; it is passed as one argument, never through a shell. |
| Runtime API pointed at a remote host | `local_address` allows only `http` to loopback. |
| Huge file or topic exhausts memory | Bounded reads, 256-record buffer, 500-row history, 16 KB bodies. |
| Secrets in errors | Errors name fields/lines/files, never values; `actions.json` holds no credentials (the cluster is referenced by id). |
| `kill` on the wrong process | Only a port that answers as a Test Tool is touched; pids 0 and 1 are refused. |

---

## 15. Known gaps and stale docs

Things a new reader might trip on, verified against the code at the time of writing:

1. **`stop_on_retryable` is never enabled** by the app (see [section 6](#debug-mode-and-stop_on_retryable)). The mechanism and tests exist; no setting reaches it.
2. **The original PRD was folded into this guide** and deleted. Its SAM, *Raw value* payload and template-discovery designs were dropped; see [section 17](#17-product-context-and-roadmap) for what remains.
3. **Stop waits at most about 3.5 s** for calls in progress (`MAX_STOP_WAIT` 3 s + 0.5 s slack), not 10 s.
4. **History is memory-only** and per run of KUI. Any "re-run from history" or MQL filter planned for phase 1.1 does not exist in this crate.
5. **Only one record per invocation.** There is no MSK batching.
6. **Only `LocalLambda` exists**; `Executor` is an enum with one variant on purpose, as the extension seam.

---

## 16. Quick reference: how a trigger works

The short, user-facing version of sections 4 to 8, for someone who only wants to know what KUI does and how to
point it at a function. KUI does on your machine what an AWS [MSK event source mapping][esm-msk] does in the
cloud. It reads a Kafka topic and calls your function once per message. It never talks to AWS.

### 16.1 Flow

```mermaid
sequenceDiagram
    participant K as Kafka topic
    participant U as KUI
    participant T as Lambda Test Tool
    participant F as Your function (IDE)
    U->>T: GET /lambda-runtime-api/healthcheck
    U->>K: join group kui-action-<slug>, poll
    K-->>U: record
    U->>T: POST /2015-03-31/functions/{name}/invocations<br/>(MSK event, 1 record)
    F->>T: GET next event for {name}
    T-->>F: event
    F-->>T: response or error
    T-->>U: response
    U->>K: commit offset
```

1. **Stream** (on the Action page) checks that the Test Tool answers, then joins the [consumer group][kafka-consumers]
   and polls the topic, starting from the group's committed offsets, or from Latest or Earliest
   ([`auto.offset.reset`][kafka-reset]).
2. **Schedule.** At most one call per partition, and `concurrency` calls in total, so messages stay in order
   within a partition.
3. **Invoke.** Each record becomes an [MSK event][esm-msk], sent with the Lambda [Invoke API][invoke]
   (`RequestResponse`).
4. **Commit.** The offset is committed only after the call finishes.

### 16.2 Trigger one message from a topic

On the message table, the **Trigger lambda** button sends one chosen message to an Action's function. It is
a normal call inside the app, not a REST API that KUI exposes. KUI has no server of its own; the only HTTP
in the picture is the one KUI makes **to** the Test Tool.

```mermaid
sequenceDiagram
    autonumber
    participant UI as Message table (React)
    participant D as KUI desktop (Rust)
    participant K as Kafka
    participant T as Lambda Test Tool
    participant F as Your function (IDE, breakpoint)
    UI->>D: Tauri command send_to_action(actionId, partition, offset)
    D->>T: GET /lambda-runtime-api/healthcheck
    D->>K: fetch that one record (no consumer group, no commit)
    D->>T: POST /2015-03-31/functions/{name}/invocations<br/>(MSK event with 1 record, waits up to 15 min)
    F->>T: GET next event for {name}
    T-->>F: the event
    F-->>T: result or error
    T-->>D: HTTP response
    D-->>UI: execution detail (request, response, status, duration)
```

1. **UI to Rust: a Tauri command, not REST.** `SendToActionButton` calls `send_to_action` through `callCommand`
   (`frontend/features/actions/api.ts`). Tauri carries it from the webview to the Rust process on the same
   machine. Nothing listens on a port for this step.
2. **Rust to Kafka.** `service/run.rs::send_one` stops this Action's stream if one is running, then reads the
   single record at that partition and offset with `kafka::fetch`.
3. **Rust to Test Tool: plain HTTP.** The record is wrapped in an MSK event and POSTed to the Invoke endpoint
   from [16.1](#161-flow). This is the only network call to the Test Tool, and it is the same call the stream uses.
4. **Test Tool to your function.** The Test Tool does not push into your process. It holds the event in the
   queue named `{functionName}`, and your function, running under the IDE debugger with
   `AWS_LAMBDA_RUNTIME_API` set, **pulls** it from there. That is why a breakpoint hits: the POST stays open
   until your function answers, which is why this path waits up to 15 minutes.
5. **Back up the chain.** The Test Tool's HTTP response becomes the result the UI shows (`SendResultSheet`).

Two things follow from this:

- The function must be **running and waiting** (started from your IDE) before you press the button. If the
  name doesn't match, nothing reads the queue and the call ends as **No answer**.
- The only link between the Action and the function is the **function name** ([16.3](#163-how-kui-finds-your-function)).

### 16.2.1 Where this happens in the Rust code

Both paths build the same `Plan` and end in the same HTTP call. They differ only in what drives the plan.

| Step | Stream (all messages) | Trigger (one message) |
|---|---|---|
| Tauri command | `commands.rs::start_action` | `commands.rs::send_to_action` |
| Service | `service/run.rs::start` | `service/run.rs::send_one` |
| Health check | `executor::check_target` -> `lambda/plan.rs::check_target` -> `probe` | same |
| Build the plan | `executor::plan` -> `lambda/plan.rs::plan` | same |
| Get records | `kafka::subscribe`, consumer polled by `run::run` (`run/runner.rs`) | `kafka::fetch` (one record, no group) |
| Per record | `Runner::start` (`run/runner.rs`) calls `Plan::prepare`, then spawns the invocation on the Tokio runtime | `run/single.rs::send_one` calls `Plan::prepare`, then spawns and polls the invocation for cancel |
| Result | sent to the runner, then committed | recorded in the log and returned to the UI |

`commands.rs` and `service/run.rs` are under `crates/kui_desktop/src/features/actions/`; everything else is under
`crates/kui_actions/src/`.

The call to the Test Tool is made in exactly one place:

1. `lambda/plan.rs::plan` builds a `Call` (the URL from `lambda/client.rs::invocation_url`, the function name and the
   timeout) and stores a closure in `Plan.invoke`.
2. `Plan::prepare` (`run/plan.rs`) builds the MSK event with `Plan.build`, then calls that closure.
3. The closure runs `lambda/invoke.rs::invoke`, which does the `POST` with `X-Amz-Invocation-Type: RequestResponse`.
   `lambda/response.rs::read_response` turns the answer into an `Outcome`.

So to change what is sent or how, edit `lambda/invoke.rs` (headers, timeout, transport errors) or `payload::build`
(the event body). Don't add a second HTTP call in the stream or in `send_one`.

The one-message timeout is `executor::SEND_ONE_TIMEOUT` (15 min), applied by `executor::for_one_message`. The
stream uses the Action's own `timeout_secs`.

### 16.3 How KUI finds your function

KUI doesn't look up functions. Each Action saves one `endpoint` and one `functionName`. The **name** is the
only link between KUI and your process:

```mermaid
flowchart LR
    U[KUI] -- "POST …/functions/OrderProcessor/invocations" --> Q[(Test Tool queue<br/>OrderProcessor)]
    F["Your function<br/>AWS_LAMBDA_RUNTIME_API=localhost:5050/OrderProcessor"] -- "polls Runtime API" --> Q
```

- Your function gets events through the [Lambda Runtime API][runtime-api]. The [Test Tool][test-tool] serves
  one queue per name taken from the end of `AWS_LAMBDA_RUNTIME_API`.
- **Names must match.** Otherwise the event waits in a queue nothing reads, and the call ends as **No answer**.
  The Test Tool accepts any name, so the health check can't catch a wrong one.

Where the name comes from:

| Step | What happens |
|---|---|
| Pick folder | KUI suggests the logical ID from the nearest [SAM `template.yaml`][sam], or the folder's name |
| Save | Name → `actions.json`. Folder → `function-projects.json`, so shared files never contain your paths |
| Set up | Writes `AWS_LAMBDA_RUNTIME_API=<host>:<port>/<name>` into `launchSettings.json` (.NET) or `.vscode/launch.json` |

If you rename the function, run **Set up** again. Details: [section 10](#10-linking-and-setting-up-the-users-function-function).

### 16.4 How the Executions grid loads

```mermaid
flowchart LR
    R[Run loop / Send one] -->|record| L[(RunLog<br/>in memory, 500 per Action)]
    G[Executions grid] -->|action_history every 1 s while running| L
    D[Execution tab] -->|action_execution once, cached| L
```

- The grid shows what KUI recorded. It never reads Kafka or the Test Tool.
- History is kept in memory only: it survives Stop and is lost when KUI quits. Past 500 rows, the oldest
  are dropped.
- The list comes without bodies, so filtering and paging work in the UI. Opening a row fetches its request
  and response, each cut to 16 KB.

### 16.5 Running the Test Tool

```bash
dotnet lambda-test-tool start --lambda-emulator-port 5050
```

When you link a .NET folder, KUI starts the Test Tool if nothing answers on that port yet, and leaves it
running. KUI never starts or stops your function. Paused at a breakpoint? The event waits until you continue.

### 16.6 Results

| Result | Meaning | Committed? |
|---|---|---|
| Succeeded | 2xx | Yes |
| Function error | 2xx with [`X-Amz-Function-Error`][invoke]: your code threw | Yes |
| Failed | Bad payload or another HTTP error | Yes |
| No answer | Timeout, endpoint down, name nobody reads | Yes, unless **debug mode** is on |

There are no retries. Delivery is **at-least-once**, so a Stop, crash or rebalance can run a message again.
Make handlers [idempotent][retries]. The full table of cases is in [section 6](#6-delivery-guarantees-the-part-to-get-right).

### 16.7 Limits and safety

- Timeout: 30 s by default, 15 min at most. At most 256 records are buffered; when every slot is busy, KUI
  stops fetching.
- Stop waits up to about 3.5 s for calls in progress, then commits what finished. Calls still running are not
  committed, so they run again on the next Start.
- **Send one message** (from the message table) takes the same path, with no group and no commit.
- Endpoint must be a bare `http(s)://host:port`. Redirects aren't followed. Function names are at most
  140 characters, with no `/`, `?` or spaces.

### 16.8 References

| Topic | Official doc |
|---|---|
| Lambda with Amazon MSK (event source mapping, event shape) | [AWS: Using Lambda with Amazon MSK][esm-msk] |
| Invoke API, `X-Amz-Function-Error` | [AWS: Invoke][invoke] |
| How a function gets events | [AWS: Lambda Runtime API][runtime-api] |
| Local runtime KUI calls | [aws-lambda-dotnet: Lambda Test Tool v2][test-tool] |
| SAM function, `Handler`, `CodeUri` | [AWS SAM: AWS::Serverless::Function][sam] |
| Retries and idempotency | [AWS: Error handling and automatic retries in Lambda][retries] |
| Consumer groups and offsets | [Apache Kafka: Concepts and terms][kafka-consumers] |
| Start position | [Apache Kafka: `auto.offset.reset`][kafka-reset] |

[esm-msk]: https://docs.aws.amazon.com/lambda/latest/dg/with-msk.html
[invoke]: https://docs.aws.amazon.com/lambda/latest/api/API_Invoke.html
[runtime-api]: https://docs.aws.amazon.com/lambda/latest/dg/runtimes-api.html
[test-tool]: https://github.com/aws/aws-lambda-dotnet/tree/master/Tools/LambdaTestTool-v2
[sam]: https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-resource-function.html
[retries]: https://docs.aws.amazon.com/lambda/latest/dg/invocation-retries.html
[kafka-consumers]: https://kafka.apache.org/documentation/#intro_concepts_and_terms
[kafka-reset]: https://kafka.apache.org/documentation/#consumerconfigs_auto.offset.reset

---

## 17. Product context and roadmap

Kept from the original PRD, which described a SAM-based design that was since replaced by the Lambda Test Tool.

### Mental model: EventBridge Pipes on your laptop

An Action is *source → optional filter → target*, run by KUI with no EventBridge, IAM, MSK or deployment involved.

| EventBridge Pipes | KUI Action |
|---|---|
| Source: MSK / self-managed Kafka | Any cluster saved in KUI |
| Filtering (event patterns) | MQL filter (planned) |
| Target: Lambda function | Local Lambda executor (built) |
| Target: API destination | HTTP executor (planned) |
| CloudWatch logs and metrics | Execution history in KUI |

A handler that works with an Action should work unchanged behind the real event source mapping, because it gets the
same event shape. KUI imitates the behaviour developers depend on; it does not emulate the EventBridge API or read pipe
definitions.

### Non-goals

- Calling or importing EventBridge, AWS deployment management or production event source mappings.
- A Lambda runtime, or parsing handler source code.
- Running while KUI is closed, or across machines.
- Retries, dead-letter topics, transactional or exactly-once processing.
- Writing results back to Kafka (a "Kafka produce" executor could come later as a separate executor).

Throughput target is a developer's laptop: tens of messages per second.

### Scenarios

1. **Debug a failing message**: start from the offset that failed and step through the handler in the IDE.
2. **Develop against live traffic**: keep an Action running and watch each response.
3. **Test an existing MSK consumer unchanged**: it receives a correctly shaped MSK event.
4. **Replay** a message from history after fixing a bug (planned).
5. **Call a local service** such as `http://localhost:8080/webhook` (planned).

### Why `reqwest` and not the AWS SDK

The Invoke API is one HTTP call and the Test Tool does not check SigV4. `aws-sdk-lambda` and `aws-config` would add a
large dependency tree for CI to audit and would look for AWS credentials on the machine, which this feature must not
touch. Revisit only if a real deployed-Lambda target is ever in scope.

### Consumer groups

Each Action gets its own group `kui-action-<slug>`, so it never takes partitions from a real application. Joining an
existing group needs explicit confirmation, because KUI will rebalance it and commit offsets for it. Start counts as the
explicit user action that the security rules require.

### Roadmap (none of this exists yet)

| Phase | Scope |
|---|---|
| 1.1 | Re-run from history, "Invoke once" with a test payload, MQL filter on the source (non-matching messages are skipped and committed), EventBridge Pipes payload mode, stop-on-error option |
| 2 | **HTTP executor.** Config: method, URL, headers, body mode (raw or JSON envelope), timeout, concurrency. Success is any 2xx. Secret header values (e.g. `Authorization`) go to the OS keychain like cluster passwords, never `actions.json`, and are masked in history. Non-localhost URLs get a warning |
| 3 | **Local Azure Functions executor** for Kafka-triggered functions through Core Tools (`func start`, default `:7071`, `POST /admin/functions/{name}` with `{"input": "<payload>"}`, discovery by `GET /admin/functions`) |
| Later | Custom process executor, Kafka produce executor, MSK batch size > 1, history export |

**Pipes event.** Pipes hands its target a flat JSON *array* of records (`eventSource`, `eventSourceArn`,
`eventSourceKey` = `topic-partition`, `topic`, `partition`, `offset`, `timestamp`, `timestampType`, `key`, `value`,
`headers`) instead of the `records` map. Confirm the fields against AWS's Pipes Kafka documentation and capture a golden
file before building it.

**Azure proof of concept first.** Before building phase 3, confirm that (1) a Kafka-triggered function accepts input
through the admin endpoint and the payload binds to `string`, `KafkaEventData<string>` and a POCO, in .NET isolated and
one other language; (2) the response carries enough for history (the endpoint returns `202` without the result, so
status may have to come from host logs); (3) whether the admin key is needed (if so, keychain and masking). If (1)
fails, drop the executor and document an HTTP-triggered wrapper instead. New errors to add: Core Tools missing, host not
running, function not in `/admin/functions`, binding error.

### Open questions

1. Per-cluster Actions page in the sidebar (current) or a global page?
2. Persist history across restarts, or stay memory-only?
3. MSK batch size > 1: worth doing for parity with AWS?
4. Phase 3: is a result that comes only from host logs good enough?
