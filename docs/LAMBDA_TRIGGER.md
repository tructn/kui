# How KUI triggers a Lambda function

KUI does on your machine what an AWS [MSK event source mapping][esm-msk] does in the cloud. It reads a Kafka
topic and calls your function once per message. It never talks to AWS.

## Flow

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

1. **Stream** (on the Action page) checks that the Test Tool answers, then joins the [consumer group][kafka-consumers] and polls the
   topic, starting from the group's committed offsets, or from Latest or Earliest ([`auto.offset.reset`][kafka-reset]).
2. **Schedule.** At most one call per partition, and `concurrency` calls in total, so messages stay in order
   within a partition.
3. **Invoke.** Each record becomes an [MSK event][msk-event], sent with the Lambda [Invoke API][invoke]
   (`RequestResponse`).
4. **Commit.** The offset is committed only after the call finishes.

## How KUI finds your function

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

If you rename the function, run **Set up** again.

## How the Executions grid loads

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

## Running the Test Tool

```bash
dotnet lambda-test-tool start --lambda-emulator-port 5050
```

When you link a .NET folder, KUI starts the Test Tool if nothing answers on that port yet, and leaves it
running. KUI never starts or stops your function. Paused at a breakpoint? The event waits until you continue.

## Results

| Result | Meaning | Committed? |
|---|---|---|
| Succeeded | 2xx | Yes |
| Function error | 2xx with [`X-Amz-Function-Error`][invoke]: your code threw | Yes |
| Failed | Bad payload or another HTTP error | Yes |
| No answer | Timeout, endpoint down, name nobody reads | Yes, unless **debug mode** is on |

There are no retries. Delivery is **at-least-once**, so a Stop, crash or rebalance can run a message again.
Make handlers [idempotent][idempotent].

## Limits and safety

- Timeout: 30 s by default, 15 min at most. At most 256 records are buffered; when every slot is busy, KUI
  stops fetching.
- Stop waits up to about 10 s for calls in progress, then commits what finished.
- **Send one message** (from the message table) takes the same path, with no group and no commit.
- Endpoint must be a bare `http(s)://host:port`. Redirects aren't followed. Function names are at most
  140 characters, with no `/`, `?` or spaces.

## Code map

| Piece | File |
|---|---|
| Target → plan, invoke URL | `crates/kui_actions/src/lambda/plan.rs`, `client.rs` |
| HTTP call, response | `crates/kui_actions/src/lambda/invoke.rs`, `response.rs` |
| MSK event | `crates/kui_actions/src/payload/msk.rs` |
| Run loop, scheduling | `crates/kui_actions/src/run/runner.rs`, `scheduler.rs` |
| Execution history | `crates/kui_actions/src/run/log.rs` |
| Name and handler detection | `crates/kui_actions/src/function/detect.rs` |
| Set up (`AWS_LAMBDA_RUNTIME_API`) | `crates/kui_actions/src/function/setup.rs` |
| Grid | `frontend/features/actions/components/executions-panel.tsx`, `queries.ts` |
| Full design | `docs/prd/kui-actions.md` |

## References

| Topic | Official doc |
|---|---|
| Lambda with Amazon MSK (event source mapping, event shape) | [AWS: Using Lambda with Amazon MSK][esm-msk] |
| Invoke API, `X-Amz-Function-Error` | [AWS: Invoke][invoke] |
| How a function gets events | [AWS: Lambda Runtime API][runtime-api] |
| Local runtime KUI calls | [aws-lambda-dotnet: Lambda Test Tool v2][test-tool] |
| SAM function, `Handler`, `CodeUri` | [AWS SAM: AWS::Serverless::Function][sam] |
| Retries and idempotency | [AWS: Error handling and automatic retries in Lambda][idempotent] |
| Consumer groups and offsets | [Apache Kafka: Concepts and terms][kafka-consumers] |
| Start position | [Apache Kafka: `auto.offset.reset`][kafka-reset] |

[esm-msk]: https://docs.aws.amazon.com/lambda/latest/dg/with-msk.html
[msk-event]: https://docs.aws.amazon.com/lambda/latest/dg/with-msk.html
[invoke]: https://docs.aws.amazon.com/lambda/latest/api/API_Invoke.html
[runtime-api]: https://docs.aws.amazon.com/lambda/latest/dg/runtimes-api.html
[test-tool]: https://github.com/aws/aws-lambda-dotnet/tree/master/Tools/LambdaTestTool-v2
[sam]: https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-resource-function.html
[idempotent]: https://docs.aws.amazon.com/lambda/latest/dg/invocation-retries.html
[kafka-consumers]: https://kafka.apache.org/documentation/#intro_concepts_and_terms
[kafka-reset]: https://kafka.apache.org/documentation/#consumerconfigs_auto.offset.reset
