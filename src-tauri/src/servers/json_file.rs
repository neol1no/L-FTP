use std::fs;
use std::path::Path;

use serde::de::DeserializeOwned;
use serde::Serialize;

use crate::error::AppError;

fn storage_error(path: &Path, error: impl std::fmt::Display) -> AppError {
    AppError::Storage(format!("{}: {error}", path.display()))
}

/// A missing file is an empty value, so a fresh install needs no setup.
pub fn read<T: DeserializeOwned + Default>(path: &Path) -> Result<T, AppError> {
    match fs::read_to_string(path) {
        Ok(text) => serde_json::from_str(&text).map_err(|error| storage_error(path, error)),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(T::default()),
        Err(error) => Err(storage_error(path, error)),
    }
}

/// Writes to a temporary file first so a crash cannot leave half a file.
pub fn write<T: Serialize>(path: &Path, value: &T) -> Result<(), AppError> {
    let text = serde_json::to_string_pretty(value).map_err(|error| storage_error(path, error))?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|error| storage_error(parent, error))?;
    }
    let temporary = path.with_extension("json.tmp");
    fs::write(&temporary, text).map_err(|error| storage_error(&temporary, error))?;
    fs::rename(&temporary, path).map_err(|error| storage_error(path, error))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::BTreeMap;

    #[test]
    fn missing_file_reads_as_default() {
        let directory = tempfile::tempdir().expect("tempdir");
        let value: BTreeMap<String, String> =
            read(&directory.path().join("absent.json")).expect("read");
        assert!(value.is_empty());
    }

    #[test]
    fn round_trips_and_creates_parent_folders() {
        let directory = tempfile::tempdir().expect("tempdir");
        let path = directory.path().join("nested").join("data.json");
        let value = BTreeMap::from([("a".to_string(), "b".to_string())]);

        write(&path, &value).expect("write");
        let read_back: BTreeMap<String, String> = read(&path).expect("read");

        assert_eq!(read_back, value);
        assert!(!path.with_extension("json.tmp").exists());
    }

    #[test]
    fn corrupt_file_is_a_storage_error() {
        let directory = tempfile::tempdir().expect("tempdir");
        let path = directory.path().join("bad.json");
        fs::write(&path, "{not json").expect("write");
        let result: Result<BTreeMap<String, String>, _> = read(&path);
        assert!(matches!(result, Err(AppError::Storage(_))));
    }
}
