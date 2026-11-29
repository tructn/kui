use tauri::State;

use super::model::{GroupActivity, GroupActivityRow, GroupDetail, GroupLag, GroupSummary, TopicConsumer};
use super::service;
use crate::blocking::run_blocking;
use crate::error::Result;
use crate::state::AppState;

#[tauri::command]
pub async fn list_consumer_groups(state: State<'_, AppState>, cluster_id: String) -> Result<Vec<GroupSummary>> {
    let clients = state.clients(&cluster_id)?;
    run_blocking(move || service::list(&clients)).await
}

#[tauri::command]
pub async fn consumer_group_detail(
    state: State<'_, AppState>,
    cluster_id: String,
    group: String,
) -> Result<GroupDetail> {
    let clients = state.clients(&cluster_id)?;
    run_blocking(move || service::detail(&clients, &group)).await
}

#[tauri::command]
pub async fn consumer_group_activity(
    state: State<'_, AppState>,
    cluster_id: String,
    group: String,
) -> Result<GroupActivity> {
    let clients = state.clients(&cluster_id)?;
    run_blocking(move || service::activity(&clients, &group)).await
}

#[tauri::command]
pub async fn consumer_group_activities(
    state: State<'_, AppState>,
    cluster_id: String,
) -> Result<Vec<GroupActivityRow>> {
    let clients = state.clients(&cluster_id)?;
    run_blocking(move || service::activities(&clients)).await
}

#[tauri::command]
pub async fn consumer_group_lags(state: State<'_, AppState>, cluster_id: String) -> Result<Vec<GroupLag>> {
    let clients = state.clients(&cluster_id)?;
    run_blocking(move || service::lags(&clients)).await
}

#[tauri::command]
pub async fn topic_consumer_groups(
    state: State<'_, AppState>,
    cluster_id: String,
    topic: String,
) -> Result<Vec<TopicConsumer>> {
    let clients = state.clients(&cluster_id)?;
    run_blocking(move || service::topic_consumers(&clients, &topic)).await
}

#[tauri::command]
pub async fn delete_consumer_group(state: State<'_, AppState>, cluster_id: String, group: String) -> Result<()> {
    let clients = state.clients(&cluster_id)?;
    service::delete(&clients, &group).await
}
