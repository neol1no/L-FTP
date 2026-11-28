//! The local terminal: a real pseudo-terminal running the user's shell.
//!
//! Only what the user types in the terminal reaches its input. Nothing that
//! comes from a server is ever written here.

use std::io::{Read, Write};
use std::path::Path;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use portable_pty::{native_pty_system, Child, CommandBuilder, MasterPty, PtySize};

use crate::error::AppError;

const READ_BUFFER: usize = 8 * 1024;
const EXIT_POLL: Duration = Duration::from_millis(100);

/// Tried in order. PowerShell 7 is preferred, and Windows PowerShell is
/// always there on Windows 10 and 11.
#[cfg(windows)]
const SHELLS: &[&str] = &["pwsh.exe", "powershell.exe"];
#[cfg(not(windows))]
const SHELLS: &[&str] = &["pwsh", "bash", "sh"];

pub struct Terminal {
    master: Box<dyn MasterPty + Send>,
    writer: Box<dyn Write + Send>,
    child: Arc<Mutex<Box<dyn Child + Send + Sync>>>,
}

fn terminal_error(error: impl std::fmt::Display) -> AppError {
    AppError::InvalidInput(format!("The terminal could not start: {error}"))
}

fn size(columns: u16, rows: u16) -> PtySize {
    PtySize {
        rows: rows.max(1),
        cols: columns.max(1),
        pixel_width: 0,
        pixel_height: 0,
    }
}

impl Terminal {
    /// Starts a shell in `folder`. `on_output` gets the raw bytes the shell
    /// prints, and `on_exit` runs once when the shell ends.
    pub fn start(
        folder: &Path,
        columns: u16,
        rows: u16,
        mut on_output: impl FnMut(Vec<u8>) + Send + 'static,
        on_exit: impl FnOnce() + Send + 'static,
    ) -> Result<Self, AppError> {
        if !folder.is_dir() {
            return Err(AppError::InvalidInput(format!(
                "{} is not a folder.",
                folder.display()
            )));
        }
        let pair = native_pty_system()
            .openpty(size(columns, rows))
            .map_err(terminal_error)?;

        let mut last_error = None;
        let mut spawned = None;
        for shell in SHELLS {
            let mut command = CommandBuilder::new(shell);
            command.cwd(folder);
            match pair.slave.spawn_command(command) {
                Ok(child) => {
                    spawned = Some(child);
                    break;
                }
                Err(error) => last_error = Some(error),
            }
        }
        let child = spawned.ok_or_else(|| {
            terminal_error(last_error.map_or_else(
                || "no shell was found".to_string(),
                |error| error.to_string(),
            ))
        })?;

        let mut reader = pair.master.try_clone_reader().map_err(terminal_error)?;
        let writer = pair.master.take_writer().map_err(terminal_error)?;
        thread::spawn(move || {
            let mut buffer = vec![0_u8; READ_BUFFER];
            loop {
                match reader.read(&mut buffer) {
                    Ok(0) | Err(_) => break,
                    Ok(count) => on_output(buffer[..count].to_vec()),
                }
            }
        });

        // Windows keeps the output open after the shell ends, so the reader
        // cannot tell. Watching the process can.
        let child = Arc::new(Mutex::new(child));
        let watched = Arc::clone(&child);
        thread::spawn(move || loop {
            thread::sleep(EXIT_POLL);
            let finished = watched
                .lock()
                .map_or(true, |mut child| !matches!(child.try_wait(), Ok(None)));
            if finished {
                on_exit();
                return;
            }
        });

        Ok(Self {
            master: pair.master,
            writer,
            child,
        })
    }

    pub fn write(&mut self, data: &[u8]) -> Result<(), AppError> {
        self.writer
            .write_all(data)
            .and_then(|()| self.writer.flush())
            .map_err(|error| AppError::Local {
                path: "terminal".into(),
                reason: error.to_string(),
            })
    }

    pub fn resize(&self, columns: u16, rows: u16) -> Result<(), AppError> {
        self.master
            .resize(size(columns, rows))
            .map_err(terminal_error)
    }

    /// Ends the shell and anything it started in the console.
    pub fn kill(&mut self) {
        if let Ok(mut child) = self.child.lock() {
            let _ = child.kill();
        }
    }
}

impl Drop for Terminal {
    fn drop(&mut self) {
        self.kill();
    }
}
