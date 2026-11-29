//! Checks on an Action from the UI before it's saved or run. What its
//! executor needs is checked by `executor::validate`.

use crate::model::Action;
use crate::{Error, Result, executor};

const MAX_NAME: usize = 100;
/// Kafka's own limit for group ids and topic names.
const MAX_KAFKA_NAME: usize = 249;

pub fn action(action: &Action) -> Result<()> {
    let name = action.name.trim();
    if name.is_empty() || name.chars().count() > MAX_NAME {
        return Err(Error::msg(format!("Give the action a name of 1 to {MAX_NAME} characters")));
    }
    if action.source.topic.is_empty() || action.source.topic.len() > MAX_KAFKA_NAME {
        return Err(Error::msg("Choose a topic"));
    }
    let group = action.source.group_id.trim();
    if group.is_empty() || group.len() > MAX_KAFKA_NAME {
        return Err(Error::msg(format!("The consumer group needs 1 to {MAX_KAFKA_NAME} characters")));
    }
    executor::validate(&action.executor)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{Executor, LambdaRuntime, LambdaTarget, Source, StartFrom};

    fn sample() -> Action {
        Action {
            id: String::new(),
            name: "Orders".into(),
            cluster_id: "local".into(),
            source: Source {
                topic: "demo.orders".into(),
                group_id: "kui-action-orders".into(),
                start_from: StartFrom::Latest,
            },
            executor: Executor::LocalLambda(LambdaTarget {
                runtime: LambdaRuntime::Sam,
                endpoint: "http://127.0.0.1:3001".into(),
                function_name: "OrderProcessor".into(),
                timeout_secs: 30,
                concurrency: 1,
            }),
        }
    }

    #[test]
    fn accepts_a_complete_action() {
        assert!(action(&sample()).is_ok());
    }

    #[test]
    fn rejects_blank_names_topics_and_groups() {
        for change in [
            (|a: &mut Action| a.name = "  ".into()) as fn(&mut Action),
            |a| a.source.topic.clear(),
            |a| a.source.group_id = " ".into(),
        ] {
            let mut a = sample();
            change(&mut a);
            assert!(action(&a).is_err());
        }
    }

    #[test]
    fn checks_the_executor_too() {
        let mut a = sample();
        let Executor::LocalLambda(target) = &mut a.executor;
        target.endpoint = "file:///etc/passwd".into();
        assert!(action(&a).is_err());
    }
}
