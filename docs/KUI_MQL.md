# The `kui_mql` crate

`crates/kui_mql` is the interpreter for **MQL**, the *message query language*: the SQL-like filter typed above the
message table. A query is the part of SQL that would follow `WHERE`:

```sql
value.status = 'shipped' AND value.items[*].qty > 3
```

This page is the map of the crate. The language itself, with every operator and a newcomer's walkthrough of the
code (lexer, parser, evaluator, the editor side, exercises), is in
[`crates/kui_mql/README.md`](../crates/kui_mql/README.md). Read that when you want depth.

| If you want to... | Read |
|---|---|
| Know what the crate does | [1. Purpose](#1-purpose) |
| Use it from Rust | [2. Public API](#2-public-api) |
| See how a query runs | [3. Pipeline](#3-pipeline) |
| Know the safety limits | [4. Limits that protect the app](#4-limits-that-protect-the-app) |
| Find a file | [5. Module reference](#5-module-reference) |
| Learn who uses it | [6. Who uses it](#6-who-uses-it) |
| Add syntax | [8. How to change things](#8-how-to-change-things) |

---

## 1. Purpose

Parse a filter once, then test it against each message. The crate has **no Kafka and no Tauri dependency**:
messages come in through the `Record` trait, so tests use a plain struct and the desktop implements the trait for
its own `Message` type.

Messages in a topic rarely share a shape, so evaluation is forgiving:

- A path can lead to many values (`[*]`, or a name applied across an array); a test passes if **any** passes.
- A **missing field matches nothing**: `=`, `<`, `LIKE` are false for it, while `!=`, `NOT LIKE`, `NOT IN` are true.
- Text and numbers compare **by meaning**: `'42' = 42`, and a date string compares with epoch milliseconds.
- A string that holds JSON can be walked into, at any depth, parsed at most once per message.

## 2. Public API

```rust
use kui_mql::Query;

let query = Query::parse("value.status = 'shipped' AND headers.source = 'web'")?; // Err(QueryError) on a typo
if query.matches(&message) {                                                     // any `impl Record`
    // keep it
}
```

| Item | What it is |
|---|---|
| `Query::parse(&str)` | Lexes and parses a query. `QueryError { message, start, end }` points at the problem in **UTF-16** offsets, the unit the webview's inputs use |
| `Query::matches(&impl Record)` | Runs the query on one message. A message that exhausts its comparison budget never matches |
| `Field::parse(&str)` / `Field::values(&record)` | One operand (`value.total`, `lower(headers.source)`) read out of each message, up to 1,000 values. Charts group and sum by it |
| `Record` | What a message must provide: `partition`, `offset`, `timestamp`, `key`, `value`, `headers` |
| `Payload { text, utf8 }` | A key or value as displayed. Only `utf8` text is tried as JSON; other bytes are matched as plain text |
| `parse_date(&str)` | Epoch milliseconds from a date written as text, shared with the chart code |

## 3. Pipeline

```mermaid
flowchart LR
    S["query text"] --> L[lexer<br/>tokens + UTF-16 spans]
    L --> P[parser<br/>Expr tree]
    P --> Q[Query]
    R["Record (one message)"] --> D["Doc<br/>lazy JSON parse"]
    Q --> E[evaluate]
    D --> E
    E --> B{bool}
```

1. **`lexer.rs`** splits text into tokens with positions. Positions are UTF-16 so the UI can underline exactly.
2. **`parser.rs`** is a recursive-descent parser. Precedence is `NOT`, then `AND`, then `OR`, and falls out of the
   order the functions call each other. It produces an `Expr` tree (`And`, `Or`, `Not`, `Compare`, `Text`, `In`,
   `Between`, `IsNull`, `Truthy`).
3. **`evaluate.rs`** walks the tree against a `Doc`, a wrapper around one `Record` that parses the key and value
   JSON the first time a path needs it. Every operand evaluates to a **list** of values, which is what makes
   `[*]` and "any matches" work with one rule.

The field roots (`key`, `value`, `headers`, `partition`, `offset`, `timestamp`) and the functions (`lower`,
`upper`, `trim`, `length`, `type`) are listed once, in `Root::ALL` and `Func::ALL` in `parser.rs`. The UI's
completion mirrors those lists in `frontend/features/messages/query/`; change both together.

## 4. Limits that protect the app

A hostile topic or query must not freeze the UI.

| Limit | Value | What happens past it |
|---|---|---|
| Nesting of parentheses, `NOT` and calls | 64 levels | A normal syntax error |
| `AND` / `OR` / `NOT` operators in one query | 500 | A normal syntax error |
| Comparisons per message | 1,000,000 | The message **does not match**, however it is combined (fails closed) |
| `LIKE` / `ILIKE` / `CONTAINS` | Draw on the same comparison budget by text length | Same as above |
| JSON-in-a-string unwrapping | 4 levels | Not walked further |
| Values one `Field` returns per message | 1,000 | Truncated |

"Fails closed" matters: an exhausted message is excluded even under `NOT` or `!=`, so a crafted payload cannot
sneak into a result set by being too expensive to test.

## 5. Module reference

| File | What it holds |
|---|---|
| `lib.rs` | `Query`, `Field`, `Record`, `Payload`, `QueryError` |
| `lexer.rs` | `tokenize`, `Tok`, `Token` |
| `parser.rs` | `parse`, `parse_operand`, `Expr`, `Operand`, `Root`, `Segment`, `Func`, `Cmp`, `TextOp` |
| `evaluate.rs` | `evaluate`, `field_values`, `Doc`, comparison by meaning, `LIKE`, `parse_date` |

## 6. Who uses it

| Caller | How |
|---|---|
| `kui_desktop` `messages` feature | `query.rs` implements `Record` for `Message`; browse, live tail and export use `Query` |
| `kui_dataviz` | Uses `Field` and `Record` to group and aggregate messages ([KUI_DATAVIZ.md](KUI_DATAVIZ.md)) |
| Frontend | `check_message_query` returns a `QueryError` so the editor can underline a typo as you type |

## 7. Tests

```bash
cargo test -p kui_mql
```

The lexer, parser and evaluator tests run in seconds and need no broker.

## 8. How to change things

| To... | Do this |
|---|---|
| Add a function (for example `abs(x)`) | Add a variant to `Func` and an entry to `Func::ALL`, handle it in `call` in `evaluate.rs`, add the name to the UI completion list, add tests |
| Add an operator | New `Expr` variant, parse it in `predicate()`, evaluate it with an exhaustive `match` (the compiler lists every place to update), add a UI keyword |
| Add a field root | Add to `Root`, `Root::ALL` and `root_values`; update the UI catalog |
| Change a limit | Change the constant (`MAX_DEPTH`, `MAX_CONNECTIVES`, `MAX_COMPARISONS`, `MAX_FIELD_VALUES`) and the table above |

README.md part II has worked exercises for the first two.
