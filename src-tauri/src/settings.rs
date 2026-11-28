//! Preferences kept between runs. Nothing secret is stored here.

use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use crate::error::AppError;
use crate::servers::json_file;

pub const MIN_CONCURRENT_TRANSFERS: u8 = 1;
pub const MAX_CONCURRENT_TRANSFERS: u8 = 6;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Theme {
    System,
    Dark,
    Light,
    Midnight,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Accent {
    Violet,
    Blue,
    Green,
    Orange,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub theme: Theme,
    pub accent: Accent,
    pub concurrent_transfers: u8,
    /// Ask GitHub for a newer release when the app starts.
    pub check_for_updates: bool,
    /// Download and install a newer release without asking first.
    pub install_updates_automatically: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            theme: Theme::Dark,
            accent: Accent::Violet,
            concurrent_transfers: 2,
            check_for_updates: true,
            install_updates_automatically: false,
        }
    }
}

impl Settings {
    pub fn validate(&self) -> Result<(), AppError> {
        if !(MIN_CONCURRENT_TRANSFERS..=MAX_CONCURRENT_TRANSFERS)
            .contains(&self.concurrent_transfers)
        {
            return Err(AppError::InvalidInput(format!(
                "Run between {MIN_CONCURRENT_TRANSFERS} and {MAX_CONCURRENT_TRANSFERS} transfers at a time."
            )));
        }
        Ok(())
    }
}

pub struct SettingsStore {
    path: PathBuf,
}

impl SettingsStore {
    pub fn new(path: PathBuf) -> Self {
        Self { path }
    }

    /// A missing file gives the defaults. A damaged one is an error rather than
    /// being silently replaced.
    pub fn load(&self) -> Result<Settings, AppError> {
        json_file::read(&self.path)
    }

    pub fn save(&self, settings: &Settings) -> Result<(), AppError> {
        settings.validate()?;
        json_file::write(&self.path, settings)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn store() -> (tempfile::TempDir, SettingsStore) {
        let directory = tempfile::tempdir().expect("tempdir");
        let store = SettingsStore::new(directory.path().join("settings.json"));
        (directory, store)
    }

    #[test]
    fn a_fresh_install_gets_the_defaults() {
        let (_directory, store) = store();
        let settings = store.load().expect("load");
        assert_eq!(settings, Settings::default());
        assert_eq!(settings.concurrent_transfers, 2);
        assert!(!settings.install_updates_automatically);
    }

    #[test]
    fn saved_settings_come_back() {
        let (_directory, store) = store();
        let chosen = Settings {
            theme: Theme::Light,
            accent: Accent::Green,
            concurrent_transfers: 4,
            check_for_updates: false,
            install_updates_automatically: true,
        };
        store.save(&chosen).expect("save");
        assert_eq!(store.load().expect("load"), chosen);
    }

    #[test]
    fn settings_files_from_older_versions_still_load() {
        let (directory, store) = store();
        std::fs::write(
            directory.path().join("settings.json"),
            r#"{"theme":"midnight"}"#,
        )
        .expect("write");
        let settings = store.load().expect("load");
        assert_eq!(settings.theme, Theme::Midnight);
        assert_eq!(settings.concurrent_transfers, 2);
    }

    #[test]
    fn rejects_a_transfer_count_outside_the_range() {
        let (_directory, store) = store();
        for bad in [0, 7, 200] {
            let settings = Settings {
                concurrent_transfers: bad,
                ..Settings::default()
            };
            assert!(store.save(&settings).is_err(), "{bad}");
        }
        assert_eq!(store.load().expect("load"), Settings::default());
    }

    #[test]
    fn serializes_for_the_window_in_camel_case() {
        let json = serde_json::to_value(Settings::default()).expect("json");
        assert_eq!(json["theme"], "dark");
        assert_eq!(json["concurrentTransfers"], 2);
        assert_eq!(json["installUpdatesAutomatically"], false);
    }
}
