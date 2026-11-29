//! KUI — a desktop GUI for Apache Kafka.
//!
//! This file only wires things together. Read a feature in `features/<name>/`
//! starting from `commands.rs` (the entry points the UI calls).

mod blocking;
mod error;
mod features;
mod file_name;
mod json_file;
mod settings;
mod state;
mod tasks;
mod updates;
mod window_size;

#[cfg(test)]
mod integration_tests;
#[cfg(test)]
mod security_tests;

use tauri::Manager;

use features::{actions, brokers, clusters, consumer_groups, generator, messages, topics};
use state::AppState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_dialog::init())
        .manage(updates::PendingUpdate::default())
        .setup(|app| {
            let config_dir = app.path().app_config_dir()?;
            let store = clusters::store::ClusterStore::load(
                config_dir.join("clusters.json"),
                Box::new(clusters::secrets::Keychain),
            )?;
            app.manage(AppState::new(store));
            app.manage(settings::SettingsStore::load(config_dir.join("settings.json"))?);
            kui_actions::function::install_journal(config_dir.join("function-processes.json"));
            app.manage(actions::ActionsState::new(
                actions::store::ActionStore::load(config_dir.join("actions.json"))?,
                actions::projects::ProjectStore::load(config_dir.join("function-projects.json"))?,
            ));
            // The version comes from package.json (via tauri.conf.json), so the title never drifts.
            if let Some(window) = app.get_webview_window("main") {
                window.set_title(&format!("KUI v{}", app.package_info().version))?;
                window_size::fit_to_monitor(&window, (960.0, 600.0));
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            settings::load_settings,
            settings::save_setting,
            updates::check_for_update,
            updates::install_update,
            clusters::commands::list_clusters,
            clusters::commands::save_cluster,
            clusters::commands::delete_cluster,
            clusters::commands::test_connection,
            brokers::commands::cluster_overview,
            topics::commands::list_topics,
            topics::commands::topic_detail,
            topics::commands::create_topic,
            topics::commands::delete_topics,
            messages::commands::browse_messages,
            messages::commands::chart_messages,
            messages::commands::produce_message,
            messages::commands::copy_messages,
            messages::commands::tail_messages,
            messages::commands::export_messages,
            messages::commands::export_chart,
            messages::commands::check_message_query,
            generator::commands::list_generators,
            generator::commands::preview_records,
            generator::commands::generate_records,
            tasks::cancel_task,
            consumer_groups::commands::list_consumer_groups,
            consumer_groups::commands::consumer_group_detail,
            consumer_groups::commands::consumer_group_activity,
            consumer_groups::commands::consumer_group_activities,
            consumer_groups::commands::consumer_group_lags,
            consumer_groups::commands::topic_consumer_groups,
            consumer_groups::commands::delete_consumer_group,
            actions::commands::list_actions,
            actions::commands::save_action,
            actions::commands::delete_action,
            actions::commands::import_actions,
            actions::commands::export_actions,
            actions::commands::action_statuses,
            actions::commands::start_action,
            actions::commands::send_to_action,
            actions::commands::stop_action,
            actions::commands::action_history,
            actions::commands::action_execution,
            actions::commands::clear_action_history,
            actions::commands::check_lambda_endpoint,
            actions::commands::function_project,
            actions::commands::pick_function_folder,
            actions::commands::link_picked_function,
            actions::commands::set_function_handler,
            actions::commands::forget_function_project,
            actions::commands::set_up_function,
            actions::commands::start_function,
            actions::commands::stop_function,
            actions::commands::function_output,
            actions::commands::list_stray_functions,
            actions::commands::stop_stray_function,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            if let tauri::RunEvent::Exit = event
                && let Some(actions) = app.try_state::<actions::ActionsState>()
            {
                actions.stop_functions();
            }
        });
}
