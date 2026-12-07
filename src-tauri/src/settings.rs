//! Preferences kept between runs. Nothing secret is stored here.

use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use crate::error::AppError;
use crate::ftp::proxy::Proxy;
use crate::servers::json_file;

pub const MIN_CONCURRENT_TRANSFERS: u8 = 1;
pub const MAX_CONCURRENT_TRANSFERS: u8 = 6;
pub const MIN_KEEP_ALIVE_SECONDS: u16 = 15;
pub const MAX_KEEP_ALIVE_SECONDS: u16 = 600;
pub const MAX_SPEED_LIMIT_KBPS: u32 = 1_000_000;
pub const MAX_RETRY_ATTEMPTS: u8 = 10;
pub const MIN_TERMINAL_FONT_SIZE: u8 = 10;
pub const MAX_TERMINAL_FONT_SIZE: u8 = 24;
pub const MAX_CUSTOM_THEMES: usize = 24;
pub const MAX_BOOKMARKS: usize = 100;
const MAX_BOOKMARK_NAME_CHARS: usize = 40;
const MAX_BOOKMARK_PATH_CHARS: usize = 1024;
const MAX_THEME_NAME_CHARS: usize = 30;
const MAX_THEME_ID_CHARS: usize = 40;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    System,
    Light,
    Dark,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DefaultEncryption {
    Ftps,
    Plain,
}

/// What to do when a transfer would replace a file that is already there.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ExistingFile {
    Ask,
    Overwrite,
    Skip,
    KeepBoth,
}

/// A theme the user made or imported. Only the accent is stored; the surfaces
/// are derived from it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CustomTheme {
    pub id: String,
    pub name: String,
    /// A color written as `#rrggbb`.
    pub accent: String,
}

/// A folder worth coming back to, on this computer or on one saved server.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Bookmark {
    pub id: String,
    pub name: String,
    /// The saved server the folder is on, or None for this computer.
    pub server_id: Option<String>,
    pub path: String,
}

impl Bookmark {
    fn validate(&self) -> Result<(), AppError> {
        let name = self.name.trim();
        if name.is_empty()
            || name.chars().count() > MAX_BOOKMARK_NAME_CHARS
            || [name, &self.path, &self.id]
                .into_iter()
                .any(|text| text.chars().any(char::is_control))
        {
            return Err(invalid("A bookmark needs a name of up to 40 characters."));
        }
        if self.path.is_empty() || self.path.chars().count() > MAX_BOOKMARK_PATH_CHARS {
            return Err(invalid("The bookmark folder is not valid."));
        }
        Ok(())
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub mode: Mode,
    /// The id of a built-in theme or of one in `custom_themes`.
    pub theme: String,
    pub custom_themes: Vec<CustomTheme>,
    pub bookmarks: Vec<Bookmark>,
    /// Used for SFTP connections.
    pub proxy: Proxy,
    pub default_encryption: DefaultEncryption,
    pub reconnect_automatically: bool,
    pub keep_alive_seconds: u16,
    pub concurrent_transfers: u8,
    pub existing_file: ExistingFile,
    pub resume_transfers: bool,
    pub show_hidden_files: bool,
    /// Total transfer speed in kilobytes per second, 0 for no limit.
    pub speed_limit_kbps: u32,
    /// How often a transfer that lost its connection is started again by itself.
    pub retry_attempts: u8,
    pub confirm_delete: bool,
    pub confirm_unencrypted: bool,
    pub notify_transfers: bool,
    pub terminal_font_size: u8,
    /// Ask GitHub for a newer release when the app starts.
    pub check_for_updates: bool,
    /// Download and install a newer release without asking first.
    pub install_updates_automatically: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            mode: Mode::Dark,
            theme: "lftp".into(),
            custom_themes: Vec::new(),
            bookmarks: Vec::new(),
            proxy: Proxy::default(),
            default_encryption: DefaultEncryption::Ftps,
            reconnect_automatically: true,
            keep_alive_seconds: 60,
            concurrent_transfers: 2,
            existing_file: ExistingFile::Ask,
            resume_transfers: true,
            show_hidden_files: true,
            speed_limit_kbps: 0,
            retry_attempts: 2,
            confirm_delete: true,
            confirm_unencrypted: true,
            notify_transfers: true,
            terminal_font_size: 13,
            check_for_updates: true,
            install_updates_automatically: false,
        }
    }
}

fn is_hex_color(text: &str) -> bool {
    text.len() == 7 && text.starts_with('#') && text[1..].chars().all(|c| c.is_ascii_hexdigit())
}

fn is_theme_id(text: &str) -> bool {
    !text.is_empty()
        && text.len() <= MAX_THEME_ID_CHARS
        && text
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
}

fn invalid(message: &str) -> AppError {
    AppError::InvalidInput(message.into())
}

impl CustomTheme {
    fn validate(&self) -> Result<(), AppError> {
        let name = self.name.trim();
        if name.is_empty()
            || name.chars().count() > MAX_THEME_NAME_CHARS
            || name.chars().any(char::is_control)
        {
            return Err(invalid("Give the theme a name of up to 30 characters."));
        }
        if !is_theme_id(&self.id) {
            return Err(invalid("The theme id is not valid."));
        }
        if !is_hex_color(&self.accent) {
            return Err(invalid("Write the accent color as #rrggbb."));
        }
        Ok(())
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
        if !(MIN_KEEP_ALIVE_SECONDS..=MAX_KEEP_ALIVE_SECONDS).contains(&self.keep_alive_seconds) {
            return Err(AppError::InvalidInput(format!(
                "Keep connections alive every {MIN_KEEP_ALIVE_SECONDS} to {MAX_KEEP_ALIVE_SECONDS} seconds."
            )));
        }
        if self.speed_limit_kbps > MAX_SPEED_LIMIT_KBPS {
            return Err(AppError::InvalidInput(format!(
                "Limit the speed to at most {MAX_SPEED_LIMIT_KBPS} KB/s, or use 0 for no limit."
            )));
        }
        if self.retry_attempts > MAX_RETRY_ATTEMPTS {
            return Err(AppError::InvalidInput(format!(
                "Retry at most {MAX_RETRY_ATTEMPTS} times."
            )));
        }
        if !(MIN_TERMINAL_FONT_SIZE..=MAX_TERMINAL_FONT_SIZE).contains(&self.terminal_font_size) {
            return Err(AppError::InvalidInput(format!(
                "Use a terminal font size from {MIN_TERMINAL_FONT_SIZE} to {MAX_TERMINAL_FONT_SIZE}."
            )));
        }
        if !is_theme_id(&self.theme) {
            return Err(invalid("The theme id is not valid."));
        }
        if self.custom_themes.len() > MAX_CUSTOM_THEMES {
            return Err(invalid("There are too many custom themes."));
        }
        for theme in &self.custom_themes {
            theme.validate()?;
        }
        self.proxy.validate()?;
        if self.bookmarks.len() > MAX_BOOKMARKS {
            return Err(invalid("There are too many bookmarks."));
        }
        for bookmark in &self.bookmarks {
            bookmark.validate()?;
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

    fn custom(id: &str, name: &str, accent: &str) -> CustomTheme {
        CustomTheme {
            id: id.into(),
            name: name.into(),
            accent: accent.into(),
        }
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
            mode: Mode::Light,
            theme: "moss".into(),
            custom_themes: vec![custom("sunset", "Sunset", "#ff7a59")],
            default_encryption: DefaultEncryption::Plain,
            keep_alive_seconds: 120,
            existing_file: ExistingFile::KeepBoth,
            concurrent_transfers: 4,
            check_for_updates: false,
            install_updates_automatically: true,
            ..Settings::default()
        };
        store.save(&chosen).expect("save");
        assert_eq!(store.load().expect("load"), chosen);
    }

    #[test]
    fn a_file_with_only_some_settings_fills_in_the_rest() {
        let (directory, store) = store();
        std::fs::write(
            directory.path().join("settings.json"),
            r#"{"mode":"light","theme":"tide"}"#,
        )
        .expect("write");
        let settings = store.load().expect("load");
        assert_eq!(settings.mode, Mode::Light);
        assert_eq!(settings.theme, "tide");
        assert_eq!(settings.concurrent_transfers, 2);
    }

    #[test]
    fn rejects_values_outside_their_range() {
        let (_directory, store) = store();
        let bad = [
            Settings {
                concurrent_transfers: 0,
                ..Settings::default()
            },
            Settings {
                concurrent_transfers: 7,
                ..Settings::default()
            },
            Settings {
                keep_alive_seconds: 5,
                ..Settings::default()
            },
            Settings {
                terminal_font_size: 40,
                ..Settings::default()
            },
        ];
        for settings in bad {
            assert!(store.save(&settings).is_err(), "{settings:?}");
        }
        assert_eq!(store.load().expect("load"), Settings::default());
    }

    #[test]
    fn rejects_malformed_themes() {
        let (_directory, store) = store();
        for theme in [
            custom("ok", "", "#ffffff"),
            custom("ok", "Name", "red"),
            custom("ok", "Name", "#fff"),
            custom("Not Valid", "Name", "#ffffff"),
            custom("ok", "Bad\nname", "#ffffff"),
        ] {
            let settings = Settings {
                custom_themes: vec![theme],
                ..Settings::default()
            };
            assert!(store.save(&settings).is_err());
        }
        let bad_id = Settings {
            theme: "../escape".into(),
            ..Settings::default()
        };
        assert!(store.save(&bad_id).is_err());
    }

    #[test]
    fn serializes_for_the_window_in_camel_case() {
        let json = serde_json::to_value(Settings::default()).expect("json");
        assert_eq!(json["mode"], "dark");
        assert_eq!(json["theme"], "lftp");
        assert_eq!(json["existingFile"], "ask");
        assert_eq!(json["keepAliveSeconds"], 60);
        assert_eq!(json["installUpdatesAutomatically"], false);
    }

    #[test]
    fn rejects_a_speed_limit_or_retry_count_out_of_range() {
        let too_fast = Settings {
            speed_limit_kbps: MAX_SPEED_LIMIT_KBPS + 1,
            ..Settings::default()
        };
        let too_many = Settings {
            retry_attempts: MAX_RETRY_ATTEMPTS + 1,
            ..Settings::default()
        };
        assert!(too_fast.validate().is_err());
        assert!(too_many.validate().is_err());
        assert!(Settings::default().validate().is_ok());
    }

    #[test]
    fn rejects_a_bookmark_without_a_name_or_with_control_characters() {
        let bookmark = |name: &str, path: &str| Bookmark {
            id: "b1".into(),
            name: name.into(),
            server_id: None,
            path: path.into(),
        };
        let with = |bookmark: Bookmark| Settings {
            bookmarks: vec![bookmark],
            ..Settings::default()
        };
        assert!(with(bookmark("Work", "/work")).validate().is_ok());
        assert!(with(bookmark("  ", "/work")).validate().is_err());
        assert!(with(bookmark("Work", "/a\tb")).validate().is_err());
        assert!(with(bookmark("Work", "")).validate().is_err());
    }
}
