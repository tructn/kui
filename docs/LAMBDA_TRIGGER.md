# How KUI triggers a Lambda function

KUI plays the role of AWS's MSK event source mapping, on your machine. It reads Kafka messages and calls your
function once per message. It never talks to AWS.

```
Kafka topic ──▶ KUI consumer ──▶ MSK event JSON ──▶ POST to local endpoint ──▶ your function
                    ▲                                                              │
                    └────────── commit offset after the function answers ◀─────────┘
```

## Steps

1. **Start.** You press Start on an Action. KUI checks the endpoint answers (`check_target`). If not, it
   tells you the command to run instead of filling history with failures.
2. **Consume.** KUI joins the consumer group `kui-action-<slug>` and polls the topic. Start position is
   Latest, Earliest or the group's committed offsets (`kafka.rs`).
3. **Schedule.** Records queue per partition. At most one call per partition and `concurrency` overall,
   so order holds within a partition (`run/scheduler.rs`).
4. **Build the payload.** Each record becomes an AWS MSK event holding that one record (`payload/msk.rs`).
5. **Invoke.** One HTTP call (`lambda/invoke.rs`):

   ```
   POST {endpoint}/2015-03-31/functions/{functionName}/invocations
   X-Amz-Invocation-Type: RequestResponse
   ```

6. **Read the answer** (`lambda/response.rs`) and write it to execution history.
7. **Commit.** The offset is committed only after the call finishes.

## The runtime

KUI sends every invocation to the .NET Lambda Test Tool. Start it yourself:

```bash
dotnet lambda-test-tool start --lambda-emulator-port 5050
```

The Test Tool queues each event until your running process asks for it, so you can hit breakpoints in Visual
Studio or Rider. Your function's `AWS_LAMBDA_RUNTIME_API` must end in `/{functionName}`. KUI checks
`GET /lambda-runtime-api/healthcheck` before Start, and shows the result next to the Start button.
When you link a .NET function folder, KUI starts the Test Tool on the Action's endpoint port if nothing answers
there yet (it runs `~/.dotnet/tools/dotnet-lambda-test-tool start --lambda-emulator-port <port>`), and leaves it
running when KUI closes. KUI never starts or stops your function, and never stops the Test Tool.

## The payload

Same shape as AWS sends. Key and value are base64, one record per event:

```json
{
  "eventSource": "aws:kafka",
  "eventSourceArn": "arn:aws:kafka:local:000000000000:cluster/kui/<clusterId>",
  "bootstrapServers": "localhost:9092",
  "records": {
    "demo.orders-2": [
      { "topic": "demo.orders", "partition": 2, "offset": 15, "timestamp": 1764316800000,
        "timestampType": "CREATE_TIME", "key": "b3JkZXItMQ==", "value": "...", "headers": [] }
    ]
  }
}
```

The ARN is fake on purpose, so it can't be mistaken for a real cluster.

## What counts as what

| Result | Meaning | Offset committed? |
|---|---|---|
| Succeeded | 2xx, no `X-Amz-Function-Error` | Yes |
| Function error | 2xx with `X-Amz-Function-Error`: your code threw | Yes, so a bad message never blocks the Action |
| Failed | Rejected payload or other HTTP error | Yes |
| No answer | Timeout, endpoint down, unknown function | Yes, unless **debug mode** is on (then the Action stops and the same message is sent on the next Start) |

There are no retries.

## Guarantees

- **At-least-once.** Stop, crash or rebalance can run a message again. Make handlers idempotent.
- **Backpressure.** If every slot is busy, KUI stops fetching. A slow function slows the Action down and
  nothing grows without bound (buffer limit: 256 records).
- **Timeout.** Default 30 s, max 15 min. KUI stops waiting, but a local container may keep running.
- **Stop.** Stops fetching, waits for in-flight calls (at most about 10 s), commits what finished, leaves the group.
- **Send one message.** From the message table, one record goes through the same path with concurrency 1, a
  15 min timeout, and no group and no commit.

## Safety

- Redirects are never followed, so a call can't leave the endpoint you set.
- The endpoint must be a bare `http(s)://host:port` URL with no path or credentials (`validate::endpoint`).
- Starting an Action is the explicit user action that allows committing offsets. Browsing never does.

## Code map

| Piece | File |
|---|---|
| Plan: target → consumer + invoke closure | `crates/kui_actions/src/lambda/plan.rs` |
| HTTP call | `crates/kui_actions/src/lambda/invoke.rs` |
| Response → outcome | `crates/kui_actions/src/lambda/response.rs` |
| MSK event | `crates/kui_actions/src/payload/msk.rs` |
| Run loop and commits | `crates/kui_actions/src/run/runner.rs` |
| Ordering and concurrency | `crates/kui_actions/src/run/scheduler.rs` |
| Full design | `docs/prd/kui-actions.md` |
