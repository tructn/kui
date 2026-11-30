# Rust cheatsheet for KUI

The Rust you need to read and change this repo. Examples come from the code; the rules the project enforces are in
[CODE_STANDARDS.md](CODE_STANDARDS.md). The Rust book (`rustup doc --book`) covers anything deeper.

## Commands

```bash
cargo check                  # fast error check, skips codegen (a few errors only show in a full build)
cargo test -p kui_mql        # one crate
cargo test name_fragment     # tests whose name matches
bun run lint                 # cargo fmt --check + clippy -D warnings
cargo fmt                    # fix formatting
```

## Ownership and borrowing

Every value has one owner. Passing it by value moves it; the old name is dead.

```rust
let s = String::from("a");
let t = s;            // moved; `s` is unusable
let u = t.clone();    // explicit deep copy
```

| You write         | Meaning                          | Use when                        |
| ----------------- | -------------------------------- | ------------------------------- |
| `fn f(x: &T)`     | shared borrow, read only         | default for inputs              |
| `fn f(x: &mut T)` | exclusive borrow, can modify     | mutating in place               |
| `fn f(x: T)`      | takes ownership                  | storing it, or sending to a thread |

- Many `&T` **or** one `&mut T` at a time, never both. Most borrow-checker errors are this rule.
- Take `&str` and `&[T]`, not `&String` and `&Vec<T>`. Callers can pass either.
- Return owned data (`String`, `Vec<T>`) only when the caller needs to keep it.
- `Copy` types (integers, `bool`, `char`) are copied instead of moved.

## Option and Result

No null, no exceptions. Absence is `Option<T>` (`Some`/`None`). Failure is `Result<T, E>` (`Ok`/`Err`).

```rust
let Some(chosen) = chosen else { return Ok(None) };   // let-else: the else block must leave (return, break, panic)
let path = chosen.as_path().ok_or_else(|| Error::msg("Can't open that file"))?;
```

| Need                              | Use                                |
| --------------------------------- | ---------------------------------- |
| Propagate the error to the caller | `?`                                |
| `Option` into `Result`            | `.ok_or(e)` / `.ok_or_else(\|\| e)` |
| Transform the inside              | `.map(f)` / `.map_err(f)`          |
| Fallback value                    | `.unwrap_or(v)` / `.unwrap_or_default()` |
| Branch on shape                   | `match`, `if let`, `let ... else`  |

`unwrap()` and `expect()` are banned outside tests. Handle the case or return an error.

## Structs, enums, match

```rust
pub enum Error {   // abbreviated; the real one has more variants
    Kafka(KafkaError),
    Msg(String),
}

match e {
    Error::Kafka(e) => /* ... */,
    Error::Msg(m) => /* ... */,
}
```

- `match` must be exhaustive. Adding an enum variant makes the compiler list every place to update, so prefer
  an enum over a string flag. Avoid a `_ =>` catch-all when you want that safety.
- `#[derive(Debug, Clone, PartialEq)]` gives you printing, cloning and equality for free.
- `impl Foo { ... }` adds methods. `&self` reads, `&mut self` mutates, `self` consumes.

## Traits and generics

A trait is an interface. `impl From<A> for B` is how `?` converts errors automatically:

```rust
impl From<kui_kafka::Error> for Error { fn from(e: kui_kafka::Error) -> Self { /* ... */ } }
```

Bounds say what a generic type must support:

```rust
pub async fn run_blocking<T, F>(work: F) -> Result<T>
where
    F: FnOnce() -> Result<T> + Send + 'static,   // any closure (every closure is FnOnce), safe to send to another thread
    T: Send + 'static,
```

`impl Into<String>` as a parameter accepts `&str` or `String` (see `Error::msg`).

## Errors

One `Error` type in `crates/kui_desktop/src/error.rs`, built with `thiserror`:

- `#[error("...")]` is the display message. `#[from]` generates the `From` impl so `?` just works.
- It serializes to a plain string, so the UI receives the message only.
- Messages must help the user act and must never quote input that could be a secret.

## Closures and iterators

```rust
let names: Vec<String> = groups.iter().filter(|g| g.active).map(|g| g.name.clone()).collect();
```

- `iter()` borrows items, `into_iter()` consumes them, `iter_mut()` borrows mutably.
- Iterators are lazy; nothing runs until `collect()`, `sum()`, `for`, and so on.
- `move || { ... }` makes a closure take ownership of what it uses. Threads and `spawn_blocking` need it.

## Async, threads and blocking (the part most specific to KUI)

- Tauri commands marked `async` run on the async runtime. **Never block it.** librdkafka calls are blocking, so wrap
  them in `run_blocking` (`crates/kui_desktop/src/blocking.rs`), which uses `spawn_blocking`.
- `.await` only works inside `async fn`. A future does nothing until awaited.
- Shared mutable state is `Mutex<T>` (often inside `Arc<T>` for shared ownership across threads). Use the
  project's `lock(&mutex)` helper (`kui_kafka::lock`), which recovers from a poisoned mutex instead of panicking.
- `Send` means "can move to another thread", `Sync` means "can be shared by reference". The compiler checks both,
  which is why closures given to `run_blocking` need `Send + 'static`.
- Don't hold a `MutexGuard` across an `.await`.

## Serde (crossing the IPC boundary)

```rust
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]   // Rust snake_case <-> TypeScript camelCase
pub struct Foo { pub cluster_id: String }
```

Types in `model.rs` are what the frontend sees. `frontend/features/*/types.ts` mirrors them by hand, so change
both in the same commit. Use `Option<T>` for nullable fields.

## Adding a Tauri command (checklist)

1. `model.rs`: add serde types if new data crosses IPC.
2. `service.rs`: write the logic with no Tauri types, so it is testable.
3. `commands.rs`: a thin `#[tauri::command]` that takes `State<'_, ...>`, calls the service, returns `Result<T>`.
   Use `async` plus `run_blocking` for anything that touches Kafka or the disk.
4. Register it in `generate_handler!` in `crates/kui_desktop/src/lib.rs`.
5. Mirror the types in `frontend/features/<name>/types.ts` and call it through `callCommand`.

Command arguments arrive from the webview, so validate them in Rust.

## Modules and crates

- `mod x;` declares a file module, and `pub` makes an item visible outside it. `use crate::x::Y;` imports.
- `super::` is the parent module, and `crate::` is the crate root.
- The workspace has five crates (see the layout in `CLAUDE.md`). Shared dependency versions live in
  `[workspace.dependencies]` in the root `Cargo.toml`; a crate opts in with `serde = { workspace = true }`.

## Tests

Unit tests sit at the bottom of the same file:

```rust
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn missing_file_loads_default_and_save_round_trips() {
        let loaded: HashMap<String, i32> = load(&temp_path()).unwrap();   // unwrap is fine in tests
        assert!(loaded.is_empty());
    }
}
```

- Put pure logic in its own module so it tests without Kafka or a window.
- Assertion messages count as logging: name the field that leaked, never print a secret or a `Debug` dump of it.

## Lints you will hit

| Lint / rule           | Fix                                                        |
| --------------------- | ---------------------------------------------------------- |
| `unsafe_code` denied  | Find a safe API                                            |
| `dbg!`, `todo!`, `println!` warn | Remove them. clippy runs with `-D warnings`, so warnings fail the build |
| unused `Result`       | Handle it with `?`, or `let _ =` if ignoring is deliberate |
| needless `clone`      | Borrow instead (clippy flags only the obvious cases)       |

## Reading compiler errors

Read the first error only, since later ones are often fallout. Look for the `help:` line, which is often the
fix. Common ones:

- `borrow of moved value` (E0382): you used something after giving it away. Borrow it or `clone` it.
- `does not live long enough` (E0597): a reference outlives the value it points to. Keep the value alive longer.
- `cannot borrow ... as mutable because it is also borrowed as immutable` (E0502): another borrow is alive.
  Shorten its scope.
- `the trait bound ... is not satisfied`: you are missing a `derive` or an `impl`.
- `future cannot be sent between threads`: you held a non-`Send` value (like a `MutexGuard`) across `.await`.
