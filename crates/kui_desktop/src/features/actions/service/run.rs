use kui_actions::model::{Action, ExecutionDetail, RunState, RunStatus};
use kui_actions::{executor, kafka, run};
use kui_kafka::lock;

use super::super::{ActionsState, task_id};
use crate::blocking::run_blocking;
use crate::error::{Error, Result};
use crate::state::AppState;

/// Joins the Action's consumer group and starts invoking. Returns once the
/// target answered and the consumer is subscribed; the run goes on in the
/// background until `stop`.
pub async fn start(state: &AppState, actions: &ActionsState, action_id: &str) -> Result<RunStatus> {
    let action = lock(&actions.store).get(action_id)?;
    let log = actions.log(action_id);
    log.begin()?;
    let cancel = state.tasks.start(&task_id(action_id));

    let prepared = async {
        let cluster = state.clients(&action.cluster_id)?.cluster.clone();
        executor::check_target(&action.executor).await?;
        let plan = executor::plan(&action, &cluster)?;
        let source = action.source.clone();
        let consumer = run_blocking(move || Ok(kafka::subscribe(&cluster, &source)?)).await?;
        Ok::<_, Error>((plan, consumer))
    }
    .await;
    let (plan, consumer) = match prepared {
        Ok(prepared) => prepared,
        Err(e) => {
            log.fail(e.to_string());
            return Err(e);
        }
    };

    let runtime = tokio::runtime::Handle::current();
    let background = log.clone();
    std::thread::Builder::new()
        .name("kui-action".into())
        .spawn(move || {
            let result = run::run(&consumer, &plan, &background, &runtime, || cancel.is_cancelled());
            // Leave the group before reporting Stopped, so a quick restart doesn't race the old member.
            drop(consumer);
            background.finish(result);
        })
        .map_err(|e| {
            log.fail(e.to_string());
            Error::from(e)
        })?;
    Ok(log.status())
}

const STOP_POLLS: u32 = 100;
const STOP_POLL_EVERY: std::time::Duration = std::time::Duration::from_millis(100);

/// Sends the message at `partition`/`offset` of the Action's topic to its
/// target once and returns what came back. For stepping through one message
/// in a debugger: it waits up to `executor::SEND_ONE_TIMEOUT`, no other
/// message arrives meanwhile, and no offset is committed. While it waits the
/// Action shows as processing, so Stop cancels it and Start waits for it. A running stream is stopped first.
pub async fn send_one(
    state: &AppState,
    actions: &ActionsState,
    action_id: &str,
    partition: i32,
    offset: i64,
) -> Result<ExecutionDetail> {
    if partition < 0 || offset < 0 {
        return Err(Error::msg("That message position is not valid"));
    }
    let action = lock(&actions.store).get(action_id)?;
    let log = actions.log(action_id);
    stop_stream(state, actions, action_id).await?;
    log.begin()?;
    let cancel = state.tasks.start(&task_id(action_id));
    log.set_state(RunState::Processing);

    let sent = async {
        let cluster = state.clients(&action.cluster_id)?.cluster.clone();
        let executor = executor::for_one_message(&action.executor);
        executor::check_target(&executor).await?;
        let plan = executor::plan(&Action { executor, ..action.clone() }, &cluster)?;
        let topic = action.source.topic.clone();
        let record = run_blocking(move || Ok(kafka::fetch(&cluster, &topic, partition, offset)?)).await?;
        Ok::<_, Error>(run::send_one(record, &plan, &log, || cancel.is_cancelled()).await?)
    }
    .await;
    // The error goes back to the caller; it doesn't mark the Action itself as failed.
    log.finish(Ok(()));
    sent
}

/// Stops the Action's stream, if any, and waits for it to leave the group, so a
/// message sent next isn't queued behind in-flight invocations.
async fn stop_stream(state: &AppState, actions: &ActionsState, action_id: &str) -> Result<()> {
    let log = actions.log(action_id);
    if !log.status().state.is_active() {
        return Ok(());
    }
    if state.tasks.cancel(&task_id(action_id)) {
        log.set_state(RunState::Stopping);
    }
    for _ in 0..STOP_POLLS {
        if !log.status().state.is_active() {
            return Ok(());
        }
        tokio::time::sleep(STOP_POLL_EVERY).await;
    }
    Err(Error::msg("The action is still stopping; try again in a moment"))
}

/// Asks a running Action to stop. In-flight invocations finish first.
pub fn stop(state: &AppState, actions: &ActionsState, action_id: &str) -> bool {
    let stopping = state.tasks.cancel(&task_id(action_id));
    if stopping {
        actions.log(action_id).set_state(RunState::Stopping);
    }
    stopping
}
