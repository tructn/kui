use std::collections::BTreeMap;
use std::path::PathBuf;

use kui_actions::model::FunctionProject;

use crate::error::Result;
use crate::json_file;

/// Each Action's function folder, in `function-projects.json` by Action id.
/// Kept out of `actions.json` because a folder only means something on this
/// machine: shared actions files never carry it, and saving an Action from the
/// editor can't overwrite it, since only the native folder window sets it.
pub struct ProjectStore {
    path: PathBuf,
    projects: BTreeMap<String, FunctionProject>,
}

impl ProjectStore {
    pub fn load(path: PathBuf) -> Result<Self> {
        Ok(Self { projects: json_file::load(&path)?, path })
    }

    pub fn get(&self, action_id: &str) -> Option<FunctionProject> {
        self.projects.get(action_id).cloned()
    }

    pub fn set(&mut self, action_id: &str, project: FunctionProject) -> Result<()> {
        self.projects.insert(action_id.to_string(), project);
        json_file::save(&self.path, &self.projects)
    }

    pub fn remove(&mut self, action_id: &str) -> Result<()> {
        if self.projects.remove(action_id).is_some() {
            json_file::save(&self.path, &self.projects)?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use kui_actions::model::Language;

    use super::*;

    #[test]
    fn keeps_projects_by_action_across_loads() {
        let path = std::env::temp_dir().join(format!("kui-projects-{}.json", uuid::Uuid::new_v4()));
        let project = FunctionProject { dir: "/work/orders".into(), language: Language::Go, handler: String::new() };
        let mut store = ProjectStore::load(path.clone()).unwrap();
        store.set("a", project.clone()).unwrap();
        assert_eq!(ProjectStore::load(path.clone()).unwrap().get("a"), Some(project));

        store.remove("a").unwrap();
        assert_eq!(ProjectStore::load(path.clone()).unwrap().get("a"), None);
        std::fs::remove_file(path).unwrap();
    }
}
