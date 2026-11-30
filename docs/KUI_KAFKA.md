# The `kui_kafka` crate

`crates/kui_kafka` is KUI's Kafka layer. It turns a saved cluster into librdkafka clients and answers the
questions every feature asks: which topics exist, what are their offsets, which consumer groups are there and how
far have they read. It has no Tauri types and no knowledge of messages, charts or Actions. Features in
`kui_desktop` and the `kui_actions` crate build on it, and **never on each other**.

| If you want to... | Read |
|---|---|
| Know what the crate is for and what it is not | [1. Purpose](#1-purpose) |
| Find a file | [2. Module reference](#2-module-reference) |
| See how a cluster becomes a client | [3. From cluster to client](#3-from-cluster-to-client) |
| Understand the error messages | [4. Connection errors](#4-connection-errors) |
| Read offsets, groups and activity | [5. Offsets and consumer groups](#5-offsets-and-consumer-groups) |
| Know why some code is `unsafe` | [6. The `unsafe` islands](#6-the-unsafe-islands) |
| Change something | [8. How to change things](#8-how-to-change-things) |

---

## 1. Purpose

- **Owns** the cluster definition (`ClusterConfig`), the librdkafka settings built from it, the long-lived clients
  (`KafkaClients`), metadata and offset lookups, and consumer group listing, description and offsets.
- **Does not own** reading or producing messages (that is `kui_desktop`'s `messages` feature), persistence of
  clusters (the `clusters` feature, which also owns the keychain), or anything about Lambda.
- **Safe by default.** Every consumer it makes has `enable.auto.commit=false`, so browsing a topic never moves a
  real consumer group's offsets. Properties that could load native code or run a command are refused.

## 2. Module reference

| File | What it holds |
|---|---|
| `lib.rs` | Module list and the public re-exports. Also `TIMEOUT` (10 s) and `admin_options()` |
| `cluster.rs` | `ClusterConfig`, `check_properties`, `SECRET_PROPERTIES`, `is_secret_property` |
| `client.rs` | `KafkaClients`, `client_config`, `new_consumer`, `new_consumer_with`, `created` |
| `connection.rs` | `KafkaConsumer`, `ConnectionErrors`, and the functions that explain a failed request |
| `metadata.rs` | `fetch_metadata` (with retry), `partition_ids`, `single_topic`, internal-topic rules |
| `offsets.rs` | `watermarks`, `offsets_at`, `committed`, `committed_by_group` |
| `groups.rs` | `list`, `describe`, `describe_one` for consumer groups (`unsafe`) |
| `group_offsets.rs` | Committed offsets of many groups at once (`unsafe`, private) |
| `group_activity.rs` | When a group last committed and when its oldest retained record was written |
| `fetch.rs` | `fetch_one`: read exactly one message by position |
| `sync.rs` | `lock`: a `Mutex` lock that survives a poisoned mutex |
| `error.rs` | `Error` (`Kafka` or `Msg`) and `Result` |

## 3. From cluster to client

```mermaid
flowchart LR
    C[ClusterConfig] -->|check_properties| OK{allowed?}
    OK -- no --> E[Error naming the key]
    OK -- yes --> CFG[client_config]
    CFG --> A[AdminClient]
    CFG --> M["metadata consumer<br/>group kui-metadata"]
    CFG --> P[FutureProducer]
    CFG --> X["new_consumer(group)<br/>on demand"]
    A & M & P --> KC[KafkaClients]
```

`KafkaClients::connect` builds three long-lived clients: an **admin** client, a **metadata consumer** (used for
metadata, offsets and group listing; it never subscribes to a topic) and a **producer**. The desktop caches one
`KafkaClients` per cluster so the connection is not bootstrapped on every UI request. Consumers that read
messages are made on demand with `new_consumer` or `new_consumer_with` and dropped when the work is done.

### `client_config`: cluster fields to librdkafka settings

- **Only what belongs to the chosen protocol is passed on.** TLS fields apply to `SSL` and `SASL_SSL` only. SASL
  fields apply to `SASL_*` only. A password left over from an earlier choice cannot leak into another protocol.
- `PLAIN` and `SCRAM-*` send a username and password. `OAUTHBEARER` uses `sasl.oauthbearer.method=oidc` with a
  client id, secret, token endpoint and scope; librdkafka fetches and refreshes the token.
- `ssl_verify_hostname = false` sets `ssl.endpoint.identification.algorithm=none`. It defaults to on.
- **User properties go last**, so the "advanced properties" box can override the form fields.

### Denied properties

`check_properties` runs inside `KafkaClients::connect` and `new_consumer_with`, so no caller can skip it. It
rejects, by key only (never the value):

| Rejected | Why |
|---|---|
| `plugin.*`, `interceptors`, `ssl.engine.*` | librdkafka can load native code from these |
| `sasl.kerberos.*`, anything ending `.cmd` | librdkafka can run a command from these |
| `bootstrap.servers`, `metadata.broker.list`, `group.id`, `security.protocol` | owned by the app, set from the cluster's own fields |
| `enable.auto.commit`, `auto.commit.enable` | would let browsing commit offsets |

`client_config` also skips denied keys as a backstop, so a hand-edited `clusters.json` never reaches librdkafka.

### Secrets

`ClusterConfig` has a hand-written `Debug` that prints only whether each secret is `<set>`, and property **names**
without values. `SECRET_PROPERTIES` in `cluster.rs` is the single list of property keys whose value is a secret;
the desktop's keychain code (`is_secret_property`) and the leak tests both use it. A new secret key goes there.

`created()` wraps client creation so a mistyped property reports `The setting "<key>" is not valid.` instead of
librdkafka's text, which repeats the rejected value (and that may be a password).

## 4. Connection errors

librdkafka reports "no broker answered" for many different causes. `connection.rs` recovers the real one:

- `ConnectionErrors` is the client context. It stores the **last error librdkafka reported** and the bootstrap
  servers. A consumer only records errors while it is polled, so `explain` polls briefly (10 ms) once a request
  has failed.
- `explain(consumer, error)` turns a failed request into a message the user can act on:
  - Authentication failure → "rejected the sign-in ... Check the username, password and SASL mechanism."
  - SSL handshake failure → "Can't open a secure connection ... Check the security protocol and SSL settings."
  - Anything else unreachable → "Can't reach the cluster at ... If it is behind a VPN, check that the VPN is
    connected, then retry."
- `tidy` strips the broker prefix, connection state and `ipv4#` tags from librdkafka's reason.
- `describe(error)` does the same for clients that keep no context (admin, producer). It has no server name or
  recorded cause, so its message is shorter.

`metadata::fetch_metadata` **retries** while the connection comes up (budget: two full timeouts, 500 ms pause).
The first request on a fresh client races its bootstrap connection, and behind a VPN it can time out although
the cluster answers a moment later. It stops at once if the broker rejected the credentials or the TLS
handshake, since retrying cannot fix that.

## 5. Offsets and consumer groups

### Offsets (`offsets.rs`)

- `watermarks` returns `Watermarks { low, high }` for many partitions. Earliest and latest run **in parallel**.
  `message_count()` is `high - low` (an upper bound on compacted topics).
- `offsets_at` resolves a logical offset or a timestamp to real offsets. It works in chunks of 1,000 partitions
  because librdkafka matches the reply to the request with a linear search: 40,000 partitions took 13 s in one
  request and under 1 s in chunks.
- `committed` and `committed_by_group` read what groups committed. Many groups go out together on the shared
  admin client.

### Groups (`groups.rs`)

Uses librdkafka's `ListConsumerGroups` and `DescribeConsumerGroups` instead of rust-rdkafka's `fetch_group_list`.
The older requests only understand classic groups. A group on the KIP-848 `consumer` protocol (Kafka 4+) comes
back from them as *Dead* with no members, even while its consumers are reading.

`GroupDescription` has `name`, `state`, `group_type` (`Classic` or `Consumer`), `assignor`, `members` (each with a
topic to partitions assignment) and an `error` for a group that could not be described.

### Group activity (`group_activity.rs`)

Kafka stores no creation time for a group. The coordinator does append a record to `__consumer_offsets` on every
commit and membership change, and the record's own timestamp is when it was written. `scan`:

1. Computes the group's partition of `__consumer_offsets` with Java's `String.hashCode` (the same function the
   broker uses), `coordinator_partition`.
2. Reads the tail of that one partition, at most `RECORD_BUDGET` (200,000) records, for at most 20 s.
3. Parses each key (an int16 version, then the group id) and keeps records for this group. Versions 0 and 1 are
   offset commits; later versions are group metadata. A tombstone (no payload) is ignored.
4. Returns `last_commit_ms` and `first_seen_ms`. `first_seen_ms` is `None` when the partition was too large to
   read from its start, because then the oldest record is unknown.

### One message (`fetch.rs`)

`fetch_one` assigns a partition directly (no group, no commit), seeks to an offset and returns the converted
message. If the first message back is somewhere else, the offset is gone (retention, compaction, deletion) and
the error says so. The desktop's `messages` feature uses it to open one message, export a selection and copy messages, and `kui_actions` uses it for "Send one message".

## 6. The `unsafe` islands

`unsafe` is denied across the workspace. Two modules opt in with `#[allow(unsafe_code)]` because rust-rdkafka does
not wrap the librdkafka admin calls they need: `groups.rs` and `group_offsets.rs`.

- Each `unsafe` block carries a `// SAFETY:` comment saying what keeps the pointer valid.
- `group_offsets.rs` sends one `ListConsumerGroupOffsets` request per group onto a single event queue, then reads
  replies as they arrive, matching each to its group by an index stored as the request's opaque value. All
  requests ride the admin client's existing broker connections. The alternative, a consumer per group, pays a new
  connection, TLS and SASL handshake and coordinator lookup for every group (about 65 ms each locally).
- The queue is reference counted, so a reply arriving after a timeout is dropped by librdkafka instead of
  touching freed memory.

## 7. Tests

```bash
cargo test -p kui_kafka
```

Everything runs without a broker, apart from one check that librdkafka accepts OIDC settings (it guards the
`curl-static` feature and is skipped on Windows). Tests cover config translation per protocol, denied
properties, secrets never appearing in `Debug` or errors, error wording, group key parsing and the Java hash.
End-to-end tests against a real broker live in `kui_desktop` (`integration_tests.rs`, `--ignored`).

## 8. How to change things

| To... | Do this |
|---|---|
| Support a new SASL mechanism | Handle it in `client_config`; add the fields to `ClusterConfig` and the UI's `types.ts` together |
| Add a secret property | Add the key to `SECRET_PROPERTIES`; leak tests iterate it |
| Deny another property | Add it to `denied_property` and to the table test in `cluster.rs` |
| Add a cluster-wide lookup | Put it in `metadata.rs` or `offsets.rs`, batch partitions, and add a test that needs no broker |
| Wrap another librdkafka admin call | Copy the queue pattern in `group_offsets.rs`; keep the `unsafe` inside one small module |
| Add a new error explanation | Extend `rejected` or `short_cause` in `connection.rs`, with a test using a real librdkafka message |

Rules that apply here (from `docs/CODE_STANDARDS.md`): no `unwrap` or `expect` outside tests, batch requests
instead of one round trip per partition or group, errors name the setting and never quote its value.
