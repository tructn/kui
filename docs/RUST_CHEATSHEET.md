# Rust cheatsheet for KUI

A guide for reading and changing the Rust in this repo, written for someone who has never used Rust. Every example
comes from KUI's code. The rules the project enforces are in [CODE_STANDARDS.md](CODE_STANDARDS.md). For anything
deeper, the Rust book is free: run `rustup doc --book`.

**How to use this page:** read sections 1 to 4 once (they are the foundation), then treat the rest as a lookup
table. If you only have five minutes, read "The big idea" and "Ownership".

## Contents

1. [The big idea](#1-the-big-idea)
2. [Commands](#2-commands)
3. [Basic syntax](#3-basic-syntax)
4. [Ownership and borrowing](#4-ownership-and-borrowing)
5. [Option and Result](#5-option-and-result)
6. [Structs, enums, match](#6-structs-enums-match)
7. [Traits and generics](#7-traits-and-generics)
8. [Errors in KUI](#8-errors-in-kui)
9. [Closures and iterators](#9-closures-and-iterators)
10. [Async, threads and blocking](#10-async-threads-and-blocking-the-part-most-specific-to-kui)
11. [Serde: crossing the IPC boundary](#11-serde-crossing-the-ipc-boundary)
12. [Adding a Tauri command](#12-adding-a-tauri-command-checklist)
13. [Modules and crates](#13-modules-and-crates)
14. [Tests](#14-tests)
15. [Lints you will hit](#15-lints-you-will-hit)
16. [Reading compiler errors](#16-reading-compiler-errors)
17. [Glossary](#17-glossary)

---

## 1. The big idea

Rust is a compiled language that catches whole categories of bugs **before the program runs**: using freed memory,
two threads changing the same data at once, forgetting to handle `null` or an error. The price is that the compiler is
strict, and you will get compile errors that feel picky at first. They are almost always telling you about a real
bug, and they usually include a `help:` line with the fix.

Three ideas explain most of the language:

```
 1. Every value has exactly ONE owner.        (ownership)
 2. Others may BORROW it, under strict rules. (borrowing)
 3. "Missing" and "failed" are values,        (Option / Result)
    not null and not exceptions.
```

If you know TypeScript, this table maps the familiar to the new:

| TypeScript / JavaScript         | Rust                                  |
| ------------------------------- | ------------------------------------- |
| `null` / `undefined`            | `Option<T>`: `Some(x)` or `None`      |
| `throw` / `try` / `catch`       | `Result<T, E>`: `Ok(x)` or `Err(e)`   |
| `interface`                     | `trait`                               |
| discriminated union             | `enum` (much more powerful)           |
| `switch` (may miss a case)      | `match` (compiler forces every case)  |
| `const x` / `let x`             | `let x` (fixed) / `let mut x` (changeable) |
| garbage collector frees memory  | the owner frees it, decided at compile time |
| npm package                     | crate                                 |
| `package.json`                  | `Cargo.toml`                          |
| `bun` / `npm`                   | `cargo`                               |

## 2. Commands

Run these from the repo root.

```bash
cargo check                  # fast error check, skips codegen (a few errors only show in a full build)
cargo test -p kui_mql        # run tests in one crate (-p = package)
cargo test name_fragment     # run only tests whose name contains this text
bun run lint                 # cargo fmt --check + clippy -D warnings
cargo fmt                    # fix formatting automatically
```

- `cargo check` is your inner loop. It finishes much faster than a full build.
- `clippy` is a linter that suggests more idiomatic code. `-D warnings` turns every warning into an error, so
  warnings fail CI.

## 3. Basic syntax

Just enough to read the examples. Nothing here is KUI-specific.

```rust
let count = 5;               // immutable: cannot be reassigned
let mut total = 0;           // `mut` = mutable: can change
total += count;

let name: String = String::from("kui");   // type written after a colon

fn add(a: i32, b: i32) -> i32 {           // `->` is the return type
    a + b                                  // no semicolon on the last line = this is the return value
}
```

Things that surprise newcomers:

- **The last expression is the return value.** `a + b` has no `;`. Adding a `;` turns it into a statement and the
  function returns nothing. `return x;` also works, mostly for early exits.
- **Variables are immutable by default.** You opt in to change with `mut`.
- **`!` after a name means a macro**, like `println!` or `vec![1, 2]`. Treat it as a function call with special powers.
- **`::` is a path separator**: `String::from` means "the `from` function that belongs to `String`".
- **`'static`, `'a`** are lifetimes (how long a reference stays valid). You rarely write them. See the glossary.

The text types you will see most:

| Type       | What it is                         | Think of it as                   |
| ---------- | ---------------------------------- | -------------------------------- |
| `String`   | owned, growable text               | a JS string you own and can edit |
| `&str`     | borrowed view of text, read only   | a read-only window onto a string |
| `Vec<T>`   | owned, growable list               | `T[]`                            |
| `&[T]`     | borrowed view of a list, read only | a read-only window onto an array |
| `HashMap<K, V>` | key to value lookup           | `Map<K, V>`                      |

## 4. Ownership and borrowing

This is the part that makes Rust different. Take it slowly.

### Rule 1: every value has one owner

When you assign or pass a value, ownership **moves**. The old name stops working.

```rust
let s = String::from("a");
let t = s;            // moved: `t` owns the text now, `s` is unusable
let u = t.clone();    // explicit deep copy: now `t` and `u` each own their own text
```

```
  let s = String::from("a");        s ──────► "a"

  let t = s;                        s  ✗       (dead, compiler will refuse any use)
                                    t ──────► "a"

  let u = t.clone();                t ──────► "a"
                                    u ──────► "a"   (a second, separate copy)
```

Why? When the owner goes out of scope, the value is freed exactly once. With one owner there is never a double free
and never a use after free, and no garbage collector is needed.

The same thing happens when you pass a value to a function:

```rust
fn consume(s: String) { /* `s` is freed when this function ends */ }

let name = String::from("kui");
consume(name);
// println!("{name}");   // ERROR: `name` was moved into `consume`
```

Small simple types (`i32`, `bool`, `char`, and similar) are `Copy`: they are duplicated instead of moved, so they
behave the way you expect from JavaScript numbers.

### Rule 2: borrowing lets others look without taking ownership

Putting `&` in front gives a **reference**: a temporary loan. The owner keeps ownership.

```
          owner                           borrower
   ┌────────────────┐   &name (shared)   ┌──────────────┐
   │ name ─► "kui"  │ ─────────────────► │ read only    │   many allowed at once
   │                │                    └──────────────┘
   │                │   &mut name        ┌──────────────┐
   │                │ ─────────────────► │ read + write │   only ONE, and nobody else
   └────────────────┘   (exclusive)      └──────────────┘   may look while it exists
```

| You write         | Meaning                      | Use when                               |
| ----------------- | ---------------------------- | -------------------------------------- |
| `fn f(x: &T)`     | shared borrow, read only     | default for inputs                     |
| `fn f(x: &mut T)` | exclusive borrow, can modify | changing the caller's value in place   |
| `fn f(x: T)`      | takes ownership              | storing it, or sending it to a thread  |

### The one rule behind most borrow-checker errors

> At any moment you may have **many `&T`** (readers) **or one `&mut T`** (a writer). Never both.

This is the same reason you do not want one thread reading a list while another resizes it. Rust enforces it at
compile time, in single-threaded code too.

```
  OK:     reader  reader  reader            (many shared borrows)
  OK:     writer                            (one exclusive borrow)
  ERROR:  reader  writer                    (the reader could see half-changed data)
```

### Practical habits

- **Default to `&`.** Pass `&T` unless the function must keep the value or change it.
- **Take `&str` and `&[T]`, not `&String` and `&Vec<T>`.** A function taking `&str` accepts both a `String` (as
  `&name`) and a plain literal like `"abc"`. It is strictly more flexible for callers.
- **Return owned data (`String`, `Vec<T>`) only when the caller needs to keep it.** Returning a borrow is usually not
  possible for something you just built, because it would be freed when the function ends.
- **Reach for `.clone()` when stuck**, but know it costs a copy. In hot paths, borrow instead.

## 5. Option and Result

Rust has no `null` and no exceptions. A function's **type** tells you whether it can come back empty or fail.

```
  Option<T>  = "maybe a value"        Some(value)   or   None
  Result<T,E> = "value or a failure"  Ok(value)     or   Err(error)
```

You must deal with both cases before you can use the value. The compiler will not let you forget, which is why there
is no "cannot read properties of undefined" in Rust.

```rust
// let-else: unwrap the Some, or run the else block. The else block must LEAVE (return, break, panic).
let Some(chosen) = chosen else { return Ok(None) };

// Turn an Option into a Result with a helpful error, then `?` returns early on Err.
let path = chosen.as_path().ok_or_else(|| Error::msg("Can't save to that location"))?;
```

### The `?` operator

`?` means "if this is an error, return it from the current function right now; otherwise give me the value".

```
  let x = do_thing()?;          do_thing() ─┬─ Ok(v)  ──► x = v, keep going
                                            └─ Err(e) ──► return Err(e) immediately
```

It only works in a function that itself returns `Result` (or `Option`). It is Rust's replacement for `try/catch`,
and it keeps the happy path flat.

| Need                              | Use                                       |
| --------------------------------- | ----------------------------------------- |
| Propagate the error to the caller | `?`                                       |
| `Option` into `Result`            | `.ok_or(e)` / `.ok_or_else(\|\| e)`       |
| Transform the inside              | `.map(f)` / `.map_err(f)`                 |
| Fallback value                    | `.unwrap_or(v)` / `.unwrap_or_default()`  |
| Branch on shape                   | `match`, `if let`, `let ... else`         |

`ok_or_else` takes a closure so the error is only built when needed. Plain `ok_or` builds it every time.

**`unwrap()` and `expect()` are banned outside tests** by project rule (reviewers enforce it; no lint does). They
panic if the value is `None` or `Err`, and release builds use `panic = "abort"`, so that takes the whole app down.
Handle the case or return an error.

## 6. Structs, enums, match

A **struct** groups named fields, like a TypeScript object type. An **enum** is "exactly one of these variants", and
each variant can carry its own data.

```rust
pub enum Error {   // abbreviated; the real one has more variants
    Kafka(KafkaError),   // this variant carries a KafkaError
    Msg(String),         // this variant carries a String
}

match e {
    Error::Kafka(e) => /* ... */,
    Error::Msg(m) => /* ... */,
}
```

```
        Error
          │
   ┌──────┴───────┐
 Kafka(…)       Msg(String)        a value is ALWAYS exactly one of these
```

- **`match` must be exhaustive.** If you add a variant, the compiler lists every `match` that now needs updating.
  That is why the project prefers an enum over a string flag, and why you should avoid a `_ =>` catch-all when you
  want that safety net.
- **`#[derive(Debug, Clone, PartialEq)]`** auto-generates printing, cloning and equality. It is a shortcut so you do
  not write them by hand.
- **`impl Foo { ... }`** adds methods to a type. The first parameter says how the method uses the value:

| First parameter | Meaning                      | TypeScript feel                      |
| --------------- | ---------------------------- | ------------------------------------ |
| `&self`         | reads the value              | a normal getter                      |
| `&mut self`     | changes the value            | a method that mutates `this`         |
| `self`          | consumes it (value is gone)  | no direct equivalent: "use once"     |

## 7. Traits and generics

A **trait** is an interface: a list of abilities a type promises to have. `impl Trait for Type` fulfills the promise.

`From` is the one you will meet most. It converts one type into another, and it is how `?` turns a library's error
into KUI's own `Error` automatically:

```rust
impl From<kui_kafka::Error> for Error { fn from(e: kui_kafka::Error) -> Self { /* ... */ } }
```

```
  kui_kafka::Error ──?──► (calls From::from) ──► kui_desktop Error
```

**Generics** let one function work for many types. **Bounds** (`where ...`) say what the type must be able to do:

```rust
pub async fn run_blocking<T, F>(work: F) -> Result<T>
where
    F: FnOnce() -> Result<T> + Send + 'static,   // any closure (every closure is FnOnce), safe to send to another thread
    T: Send + 'static,
```

Read it as: "`run_blocking` takes some closure `F` that runs once, returns a `Result<T>`, and is safe to hand to
another thread. `T` must also be safe to hand back."

`impl Into<String>` as a parameter type accepts a `&str` or a `String`, whichever the caller has (see `Error::msg`).

## 8. Errors in KUI

There is one `Error` type, in `crates/kui_desktop/src/error.rs`, built with the `thiserror` library.

- `#[error("...")]` sets the message shown to the user.
- `#[from]` generates the `From` impl, so `?` just works with that source error.
- It serializes to a **plain string**, so the UI receives the message only.
- Messages must help the user act, and must **never quote input that could be a secret**.

```
  Kafka library fails ─► kui_kafka::Error ─?─► kui_desktop Error ─► plain string ─► UI toast
```

## 9. Closures and iterators

A **closure** is an inline function, like an arrow function: `|g| g.active` is `g => g.active`.

```rust
let names: Vec<String> = groups.iter().filter(|g| g.active).map(|g| g.name.clone()).collect();
```

```
  groups ─► iter() ─► filter(active) ─► map(name) ─► collect()
  [a,b,c]   one by      keeps a, c        "a","c"      Vec ["a","c"]
            one
```

- **Three ways to iterate:** `iter()` borrows each item, `into_iter()` consumes the list and gives you owned items,
  `iter_mut()` borrows each item so you can change it.
- **Iterators are lazy.** Nothing runs until something pulls the results: `collect()`, `sum()`, a `for` loop.
- **`move || { ... }`** makes the closure take ownership of the variables it uses, instead of borrowing them. Threads
  and `spawn_blocking` need a `'static` closure, because it may outlive the function that created it, so in practice
  you write `move`.

## 10. Async, threads and blocking (the part most specific to KUI)

KUI's backend does two kinds of work, and mixing them up freezes the app.

```
   UI click
      │
      ▼
 ┌─────────────────────────────┐        ┌───────────────────────────────┐
 │ async runtime               │        │ blocking thread pool          │
 │ (few threads, many tasks)   │        │ (threads that are ALLOWED     │
 │                             │        │  to wait)                     │
 │  #[tauri::command] async fn │        │                               │
 │        │                    │        │                               │
 │        └─ run_blocking(...) ┼───────►│  librdkafka call (blocks)     │
 │        .await  ◄────────────┼────────┤  returns the result           │
 └─────────────────────────────┘        └───────────────────────────────┘
   must never wait or sleep                 waiting here is fine
```

- Tauri commands marked `async` run on the async runtime. **Never block it.** Blocking means a call that waits
  without yielding, such as a librdkafka call or reading a big file. A blocked runtime stalls every other command and
  the UI feels frozen.
- **The fix:** wrap blocking calls in `run_blocking` (`crates/kui_desktop/src/blocking.rs`), which uses
  `spawn_blocking` to run them on the thread pool.
- **`.await`** only works inside an `async fn`. A future (the result of calling an `async fn`) does nothing until you
  `.await` it. Forgetting `.await` is a common bug.

### Sharing data between threads

- Shared, changeable state is `Mutex<T>` (a lock). It is often wrapped in `Arc<T>` (a reference-counted pointer) so
  several threads can own it.
- Use the project's helper `lock(&mutex)` from `kui_kafka::lock`. It recovers from a poisoned mutex (one whose
  holder crashed) instead of panicking.
- **Don't hold a `MutexGuard` across an `.await`.** The guard is the "I hold the lock" ticket. Keeping it while the
  task pauses can deadlock, and the compiler rejects it with `future cannot be sent between threads`.

### `Send` and `Sync`

The compiler tracks which values are safe to use across threads:

| Marker | Meaning                                  | Why you care                                      |
| ------ | ---------------------------------------- | ------------------------------------------------- |
| `Send` | can be **moved** to another thread       | closures given to `run_blocking` must be `Send`   |
| `Sync` | can be **shared by reference** across threads | state shared via `Arc` must be `Sync`        |

You never write these by hand. They are worked out for you, and the compiler only complains when you break the rule.

## 11. Serde: crossing the IPC boundary

The UI is JavaScript and the backend is Rust, so data crosses a boundary (IPC) as JSON. **Serde** converts between
Rust structs and JSON.

```rust
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]   // Rust snake_case <-> TypeScript camelCase
pub struct Foo { pub cluster_id: String }
```

```
   Rust                           JSON                        TypeScript
   Foo { cluster_id: "a" }  ──►  {"clusterId":"a"}  ──►  { clusterId: string }
   (model.rs)                                              (features/*/types.ts)
```

- Types in `model.rs` are what the frontend sees.
- `frontend/features/*/types.ts` **mirrors them by hand**. Nothing checks that they match, so change both in the
  same commit.
- Use `Option<T>` for fields that can be `null` in TypeScript.

## 12. Adding a Tauri command (checklist)

A **command** is a Rust function the UI can call. Each layer has one job:

```
  UI                 commands.rs               service.rs              Kafka / disk
  callCommand ─────► thin adapter ───────────► real logic ───────────► (via run_blocking)
  (invoke.ts)        State<'_, ...>            no Tauri types,
                     returns Result<T>         easy to unit test
                              ▲
                          model.rs: serde types shared by both sides
```

1. `model.rs`: add serde types if new data crosses IPC.
2. `service.rs`: write the logic with no Tauri types, so it is testable.
3. `commands.rs`: a thin `#[tauri::command]` that takes `State<'_, ...>`, calls the service, returns `Result<T>`.
   Use `async` plus `run_blocking` for anything that touches Kafka or the disk.
4. Register it in `generate_handler!` in `crates/kui_desktop/src/lib.rs`. If you skip this, the command compiles
   but the UI gets "command not found".
5. Mirror the types in `frontend/features/<name>/types.ts` and call it through `callCommand`.

**Command arguments arrive from the webview, so validate them in Rust.** The UI is not a trusted caller.

## 13. Modules and crates

- A **crate** is one compilable unit: a library or a program (like an npm package).
- A **module** is a namespace inside a crate. `mod x;` declares a module from the file `x.rs`.
- `pub` makes an item visible outside its module. Without it, the item is private.
- `use crate::x::Y;` imports. `super::` is the parent module, and `crate::` is the crate root.

```
  repo root (Cargo workspace)
  └── crates/
      ├── kui_kafka     Kafka client layer       ◄─┐
      ├── kui_mql       message query language     │  kui_desktop depends on
      ├── kui_dataviz   chart aggregation          │  the others
      ├── kui_actions   Actions runtime            │
      └── kui_desktop   Tauri app  ────────────────┘
```

Shared dependency versions live in `[workspace.dependencies]` in the root `Cargo.toml`. A crate opts in with
`serde = { workspace = true }`, so all five crates use the same version.

## 14. Tests

Unit tests sit at the bottom of the same file, inside a module that is only compiled for tests:

```rust
#[cfg(test)]
mod tests {
    use super::*;        // import everything from the file above

    #[test]
    fn missing_file_loads_default_and_save_round_trips() {
        let path = temp_path();
        let empty: HashMap<String, i32> = load(&path).unwrap();   // unwrap is fine in tests
        assert!(empty.is_empty());
        // ... the real test goes on to save and reload
    }
}
```

- `#[test]` marks a test function. It passes if it does not panic.
- `assert!(cond)` and `assert_eq!(a, b)` panic when the check fails.
- Put pure logic in its own module so it tests without Kafka or a window.
- **Assertion messages count as logging.** Name the field that leaked, never print a secret or a `Debug` dump of it.

## 15. Lints you will hit

| Lint / rule                      | What it means and the fix                                                  |
| -------------------------------- | -------------------------------------------------------------------------- |
| `unsafe_code` denied             | `unsafe` turns off the safety checks. Find a safe API instead              |
| `dbg!`, `todo!`, `println!` warn | Debug leftovers. Remove them. Warnings fail the build (`-D warnings`)      |
| unused `Result`                  | You ignored a possible error. Handle it with `?`, or `let _ =` if deliberate |
| needless `clone`                 | You copied when a borrow would do. Borrow instead (clippy flags obvious cases) |

## 16. Reading compiler errors

1. **Read the first error only.** Later ones are often fallout from it.
2. **Find the `help:` line.** It is often the exact fix.
3. Match it against this list:

| Error                                                                | Plain meaning and fix                                                      |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `borrow of moved value` (E0382)                                      | You used something after giving it away. Borrow it (`&x`) or `clone` it    |
| `does not live long enough` (E0597)                                  | A reference outlives the value it points to. Keep the value alive longer   |
| `cannot borrow ... as mutable because it is also borrowed as immutable` (E0502) | A reader and a writer overlap. Shorten the reader's scope |
| `the trait bound ... is not satisfied`                               | A type is missing a `derive` or an `impl` that the code needs              |
| `future cannot be sent between threads`                              | You held a non-`Send` value (like a `MutexGuard`) across `.await`          |

## 17. Glossary

| Term           | Meaning                                                                                       |
| -------------- | --------------------------------------------------------------------------------------------- |
| crate          | a package of Rust code; also the unit the compiler builds                                     |
| `cargo`        | Rust's build tool and package manager (like npm plus a bundler)                               |
| move           | handing ownership to a new owner; the old name becomes unusable                               |
| borrow         | a temporary reference (`&` or `&mut`) that does not take ownership                            |
| lifetime       | how long a reference stays valid. Written `'a`. The compiler infers it almost always          |
| `'static`      | "valid for the whole program". Required for things sent to other threads                      |
| trait          | an interface: a set of methods a type promises to provide                                     |
| derive         | a `#[derive(...)]` attribute that auto-writes a trait implementation                          |
| macro          | code that writes code, marked by `!` (`println!`, `vec!`)                                     |
| `Box<T>`       | a value stored on the heap, owned by the box                                                  |
| `Arc<T>`       | shared ownership across threads; freed when the last owner is gone                            |
| `Mutex<T>`     | a lock so only one thread changes the data at a time                                          |
| future         | a value that represents work not finished yet. Does nothing until `.await`ed                  |
| panic          | an unrecoverable crash of the current thread. Avoid it outside tests                          |
| IPC            | inter-process communication: how the webview UI calls the Rust backend                        |
