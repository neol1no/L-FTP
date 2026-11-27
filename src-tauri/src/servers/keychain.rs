use crate::error::AppError;

const SERVICE: &str = "ftp-client";

fn entry(server_id: &str) -> Result<keyring::Entry, AppError> {
    keyring::Entry::new(SERVICE, server_id).map_err(|error| AppError::Keychain(error.to_string()))
}

/// Passwords are only ever stored here, in the operating system keychain.
pub fn save_password(server_id: &str, password: &str) -> Result<(), AppError> {
    entry(server_id)?
        .set_password(password)
        .map_err(|error| AppError::Keychain(error.to_string()))
}

pub fn read_password(server_id: &str) -> Result<Option<String>, AppError> {
    match entry(server_id)?.get_password() {
        Ok(password) => Ok(Some(password)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(error) => Err(AppError::Keychain(error.to_string())),
    }
}

pub fn delete_password(server_id: &str) -> Result<(), AppError> {
    match entry(server_id)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(error) => Err(AppError::Keychain(error.to_string())),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stores_reads_and_deletes_a_password() {
        let id = format!("test-{}", uuid::Uuid::new_v4());
        assert_eq!(read_password(&id).expect("read"), None);

        save_password(&id, "dummy-password").expect("save");
        assert_eq!(
            read_password(&id).expect("read").as_deref(),
            Some("dummy-password")
        );

        delete_password(&id).expect("delete");
        assert_eq!(read_password(&id).expect("read"), None);
        delete_password(&id).expect("deleting twice is fine");
    }
}
