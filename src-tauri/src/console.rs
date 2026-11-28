//! The FTP console: a small command language over one open session.
//!
//! It is not a remote shell. Each command maps to one or two FTP commands,
//! and `quote` sends a raw FTP command with a few exceptions.

use std::path::{Path, PathBuf};
use std::sync::Arc;

use serde::Serialize;

use crate::error::AppError;
use crate::ftp::session::{ConnectParams, FtpSession};
use crate::transfers::engine::TransferEngine;
use crate::transfers::model::{Direction, Job};
use crate::transfers::paths::safe_join;
use crate::transfers::plan::join_remote;

const HELP: &[&str] = &[
    "help                 show this list",
    "pwd                  print the current folder",
    "ls [path]            list a folder",
    "cd <path>            change folder",
    "get <file> [name]    download a file to the local pane's folder",
    "put <file> [name]    upload a file from the local pane's folder",
    "mkdir <path>         create a folder",
    "rmdir <path>         remove an empty folder",
    "rm <file>            delete a file",
    "mv <from> <to>       rename or move",
    "quote <command>      send a raw FTP command",
    "clear                clear this window",
    "Quote a path that has spaces: get \"my file.txt\"",
];

/// FTP commands that open data connections or change how the control
/// connection is secured. Sending them by hand would hang the session or
/// weaken it, so `quote` refuses them.
const BLOCKED_RAW_COMMANDS: &[&str] = &[
    "PASV", "EPSV", "PORT", "EPRT", "LIST", "NLST", "MLSD", "RETR", "STOR", "STOU", "APPE", "AUTH",
    "PBSZ", "PROT", "CCC", "ABOR",
];

#[derive(Debug, PartialEq, Eq)]
pub enum Command {
    Help,
    Pwd,
    Ls(Option<String>),
    Cd(String),
    Get {
        remote: String,
        local: Option<String>,
    },
    Put {
        local: String,
        remote: Option<String>,
    },
    Mkdir(String),
    Rmdir(String),
    Rm(String),
    Mv {
        from: String,
        to: String,
    },
    Quote(String),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Tone {
    Plain,
    Success,
    Dim,
    Command,
    Warning,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ConsoleLine {
    pub text: String,
    pub tone: Tone,
}

fn line(text: impl Into<String>, tone: Tone) -> ConsoleLine {
    ConsoleLine {
        text: text.into(),
        tone,
    }
}

/// Splits on spaces, keeping "quoted text" together.
fn split_arguments(text: &str) -> Result<Vec<String>, String> {
    let mut arguments = Vec::new();
    let mut current = String::new();
    let mut in_quotes = false;
    let mut has_token = false;
    for c in text.chars() {
        match c {
            '"' => {
                in_quotes = !in_quotes;
                has_token = true;
            }
            c if c.is_whitespace() && !in_quotes => {
                if has_token {
                    arguments.push(std::mem::take(&mut current));
                    has_token = false;
                }
            }
            c => {
                current.push(c);
                has_token = true;
            }
        }
    }
    if in_quotes {
        return Err("A quote was opened but never closed.".into());
    }
    if has_token {
        arguments.push(current);
    }
    Ok(arguments)
}

fn usage(command: &str, arguments: &str) -> String {
    format!("Usage: {command} {arguments}")
}

/// Turns a typed line into a command, or a message saying what is wrong.
pub fn parse(input: &str) -> Result<Command, String> {
    let trimmed = input.trim();
    let (verb, rest) = trimmed
        .split_once(char::is_whitespace)
        .map_or((trimmed, ""), |(verb, rest)| (verb, rest.trim()));
    let verb = verb.to_ascii_lowercase();

    if verb == "quote" {
        return if rest.is_empty() {
            Err(usage("quote", "<FTP command>"))
        } else {
            Ok(Command::Quote(rest.to_string()))
        };
    }

    let arguments = split_arguments(rest)?;
    let mut arguments = arguments.into_iter();
    let mut next = || arguments.next();
    let command = match verb.as_str() {
        "help" | "?" => Command::Help,
        "pwd" => Command::Pwd,
        "ls" | "dir" => Command::Ls(next()),
        "cd" => Command::Cd(next().ok_or_else(|| usage("cd", "<path>"))?),
        "get" => Command::Get {
            remote: next().ok_or_else(|| usage("get", "<file> [name]"))?,
            local: next(),
        },
        "put" => Command::Put {
            local: next().ok_or_else(|| usage("put", "<file> [name]"))?,
            remote: next(),
        },
        "mkdir" => Command::Mkdir(next().ok_or_else(|| usage("mkdir", "<path>"))?),
        "rmdir" => Command::Rmdir(next().ok_or_else(|| usage("rmdir", "<path>"))?),
        "rm" => Command::Rm(next().ok_or_else(|| usage("rm", "<file>"))?),
        "mv" => Command::Mv {
            from: next().ok_or_else(|| usage("mv", "<from> <to>"))?,
            to: next().ok_or_else(|| usage("mv", "<from> <to>"))?,
        },
        "" => return Err("Type a command, or help.".into()),
        other => return Err(format!("Unknown command \"{other}\". Type help.")),
    };
    Ok(command)
}

/// Hides what must never be shown: the argument of `PASS` and `ACCT`,
/// whether typed bare or through `quote`.
pub fn mask_secrets(input: &str) -> String {
    let trimmed = input.trim();
    let mut parts = trimmed.splitn(3, char::is_whitespace);
    let first = parts.next().unwrap_or("");
    let (prefix, verb, rest) = if first.eq_ignore_ascii_case("quote") {
        let verb = parts.next().unwrap_or("");
        (format!("{first} "), verb, parts.next())
    } else {
        (String::new(), first, parts.next().map(|_| ""))
    };
    let secret_verb = verb.eq_ignore_ascii_case("pass") || verb.eq_ignore_ascii_case("acct");
    if secret_verb && (rest.is_some() || !prefix.is_empty()) {
        return format!("{prefix}{verb} ****");
    }
    trimmed.to_string()
}

fn raw_is_blocked(raw: &str) -> bool {
    let verb = raw
        .split_whitespace()
        .next()
        .unwrap_or("")
        .to_ascii_uppercase();
    BLOCKED_RAW_COMMANDS.contains(&verb.as_str())
}

fn reply_line(code: u32, text: &str) -> ConsoleLine {
    let tone = if code >= 400 {
        Tone::Warning
    } else {
        Tone::Dim
    };
    line(format!("{code} {text}").trim_end().to_string(), tone)
}

fn resolve(folder: &str, path: &str) -> String {
    if path.starts_with('/') {
        path.to_string()
    } else {
        join_remote(folder, path)
    }
}

fn file_name_of(path: &str) -> &str {
    path.rsplit('/').next().unwrap_or(path)
}

fn format_entry(entry: &crate::entry::FileEntry) -> String {
    let kind = if entry.is_directory { "dir " } else { "file" };
    let size = entry
        .size
        .map_or_else(|| "-".to_string(), |bytes| bytes.to_string());
    let modified = entry.modified_ms.map_or_else(String::new, format_date);
    format!("{kind} {size:>10}  {modified:<11} {}", entry.name)
}

/// Day and month in UTC, the same shape `ls -l` uses.
fn format_date(millis: i64) -> String {
    const MONTHS: [&str; 12] = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ];
    let days = millis.div_euclid(86_400_000);
    // Civil-from-days, after Howard Hinnant's date algorithms.
    let z = days + 719_468;
    let day_of_era = z.rem_euclid(146_097);
    let year_of_era =
        (day_of_era - day_of_era / 1460 + day_of_era / 36_524 - day_of_era / 146_096) / 365;
    let day_of_year = day_of_era - (365 * year_of_era + year_of_era / 4 - year_of_era / 100);
    let month_index = (5 * day_of_year + 2) / 153;
    let day = day_of_year - (153 * month_index + 2) / 5 + 1;
    let month = if month_index < 10 {
        month_index + 3
    } else {
        month_index - 9
    };
    let month_name = usize::try_from(month - 1)
        .ok()
        .and_then(|index| MONTHS.get(index))
        .copied()
        .unwrap_or("???");
    format!("{day:>2} {month_name}")
}

pub struct ConsoleContext<'a> {
    pub session: &'a mut FtpSession,
    pub params: &'a Arc<ConnectParams>,
    pub engine: &'a TransferEngine,
    pub session_id: &'a str,
    /// The folder shown in the local pane. `get` saves here and `put` reads from here.
    pub local_folder: &'a Path,
}

#[derive(Debug, Serialize)]
pub struct ConsoleOutput {
    /// What was typed, with secrets hidden.
    pub echo: String,
    pub lines: Vec<ConsoleLine>,
    /// Where the session is after the command, for the prompt.
    pub folder: Option<String>,
}

/// Runs a typed line. Mistakes in the line come back as output, not errors,
/// because they belong in the console like any other reply.
pub async fn execute(context: &mut ConsoleContext<'_>, input: &str) -> ConsoleOutput {
    let echo = mask_secrets(input);
    let lines = match parse(input) {
        Err(message) => vec![line(message, Tone::Warning)],
        Ok(command) => match run(context, command).await {
            Ok(lines) => lines,
            Err(error) => vec![line(error.to_string(), Tone::Warning)],
        },
    };
    // The prompt shows where the next command will run; a failed PWD just leaves it as it was.
    let folder = context.session.working_directory().await.ok();
    ConsoleOutput {
        echo,
        lines,
        folder,
    }
}

async fn run(
    context: &mut ConsoleContext<'_>,
    command: Command,
) -> Result<Vec<ConsoleLine>, AppError> {
    match command {
        Command::Help => Ok(HELP.iter().map(|text| line(*text, Tone::Plain)).collect()),
        Command::Pwd => reply(context, "PWD".into()).await,
        Command::Cd(path) => reply(context, format!("CWD {path}")).await,
        Command::Mkdir(path) => reply(context, format!("MKD {path}")).await,
        Command::Rmdir(path) => reply(context, format!("RMD {path}")).await,
        Command::Rm(path) => reply(context, format!("DELE {path}")).await,
        Command::Mv { from, to } => {
            let mut lines = reply(context, format!("RNFR {from}")).await?;
            if lines
                .last()
                .is_some_and(|last| last.text.starts_with("350"))
            {
                lines.extend(reply(context, format!("RNTO {to}")).await?);
            }
            Ok(lines)
        }
        Command::Quote(raw) => {
            if raw_is_blocked(&raw) {
                return Ok(vec![line(
                    "That command opens a data connection or changes encryption. Use ls, get or put instead.",
                    Tone::Warning,
                )]);
            }
            reply(context, raw).await
        }
        Command::Ls(path) => {
            let listing = context.session.list_path(path.as_deref()).await?;
            let mut lines: Vec<ConsoleLine> = listing
                .entries
                .iter()
                .map(|entry| line(format_entry(entry), Tone::Plain))
                .collect();
            if listing.skipped > 0 {
                lines.push(line(
                    format!(
                        "{} entries hidden because their names are not safe.",
                        listing.skipped
                    ),
                    Tone::Dim,
                ));
            }
            if lines.is_empty() {
                lines.push(line("(empty)", Tone::Dim));
            }
            Ok(lines)
        }
        Command::Get { remote, local } => download(context, &remote, local.as_deref()).await,
        Command::Put { local, remote } => upload(context, &local, remote.as_deref()).await,
    }
}

async fn reply(
    context: &mut ConsoleContext<'_>,
    command: String,
) -> Result<Vec<ConsoleLine>, AppError> {
    let answer = context.session.send_raw(&command).await?;
    Ok(vec![reply_line(answer.code, &answer.text)])
}

async fn download(
    context: &mut ConsoleContext<'_>,
    remote: &str,
    local_name: Option<&str>,
) -> Result<Vec<ConsoleLine>, AppError> {
    let folder = context.session.working_directory().await?;
    let remote_path = resolve(&folder, remote);
    let Some(size) = context.session.file_size(&remote_path).await? else {
        return Ok(vec![line(
            format!("{remote} was not found, or it is a folder. Use the panes for folders."),
            Tone::Warning,
        )]);
    };
    let name = local_name
        .unwrap_or_else(|| file_name_of(&remote_path))
        .to_string();
    let local_path = safe_join(context.local_folder, &[name.as_str()])?;
    if local_path.exists() {
        return Ok(vec![line(
            format!(
                "{name} already exists in the local folder. Use the panes to choose what to do."
            ),
            Tone::Warning,
        )]);
    }
    queue(
        context,
        Direction::Download,
        local_path,
        remote_path,
        &name,
        size,
    );
    Ok(vec![line(
        format!("Queued download of {name}. See Transfers."),
        Tone::Success,
    )])
}

async fn upload(
    context: &mut ConsoleContext<'_>,
    local: &str,
    remote_name: Option<&str>,
) -> Result<Vec<ConsoleLine>, AppError> {
    let candidate = PathBuf::from(local);
    let local_path = if candidate.is_absolute() {
        candidate
    } else {
        context.local_folder.join(candidate)
    };
    let metadata = std::fs::symlink_metadata(&local_path).map_err(|error| AppError::Local {
        path: local_path.display().to_string(),
        reason: error.to_string(),
    })?;
    if !metadata.is_file() {
        return Ok(vec![line(
            format!("{local} is not a file. Use the panes for folders."),
            Tone::Warning,
        )]);
    }
    let name = remote_name
        .map(str::to_string)
        .or_else(|| {
            local_path
                .file_name()
                .map(|n| n.to_string_lossy().into_owned())
        })
        .ok_or_else(|| AppError::InvalidInput("That file has no name.".into()))?;
    let folder = context.session.working_directory().await?;
    let remote_path = resolve(&folder, &name);
    if context.session.file_size(&remote_path).await?.is_some() {
        return Ok(vec![line(
            format!("{name} already exists on the server. Use the panes to choose what to do."),
            Tone::Warning,
        )]);
    }
    queue(
        context,
        Direction::Upload,
        local_path,
        remote_path,
        &name,
        metadata.len(),
    );
    Ok(vec![line(
        format!("Queued upload of {name}. See Transfers."),
        Tone::Success,
    )])
}

fn queue(
    context: &ConsoleContext<'_>,
    direction: Direction,
    local_path: PathBuf,
    remote_path: String,
    name: &str,
    size: u64,
) {
    let destination = match direction {
        Direction::Upload => remote_path
            .rsplit_once('/')
            .map_or("/", |(folder, _)| folder)
            .rsplit('/')
            .next()
            .filter(|segment| !segment.is_empty())
            .unwrap_or("/")
            .to_string(),
        Direction::Download => context
            .local_folder
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default(),
    };
    context.engine.enqueue(vec![Job {
        session_id: context.session_id.to_string(),
        params: Arc::clone(context.params),
        direction,
        local_path,
        remote_path,
        name: name.to_string(),
        destination,
        bytes_total: size,
    }]);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_each_command() {
        assert_eq!(parse("help"), Ok(Command::Help));
        assert_eq!(parse("pwd"), Ok(Command::Pwd));
        assert_eq!(parse("ls"), Ok(Command::Ls(None)));
        assert_eq!(parse("ls /a"), Ok(Command::Ls(Some("/a".into()))));
        assert_eq!(parse("cd site"), Ok(Command::Cd("site".into())));
        assert_eq!(
            parse("get a.txt b.txt"),
            Ok(Command::Get {
                remote: "a.txt".into(),
                local: Some("b.txt".into())
            })
        );
        assert_eq!(
            parse("put a.txt"),
            Ok(Command::Put {
                local: "a.txt".into(),
                remote: None
            })
        );
        assert_eq!(parse("mkdir x"), Ok(Command::Mkdir("x".into())));
        assert_eq!(parse("rmdir x"), Ok(Command::Rmdir("x".into())));
        assert_eq!(parse("rm x"), Ok(Command::Rm("x".into())));
        assert_eq!(
            parse("mv a b"),
            Ok(Command::Mv {
                from: "a".into(),
                to: "b".into()
            })
        );
    }

    #[test]
    fn commands_are_case_insensitive_and_trimmed() {
        assert_eq!(parse("  LS  "), Ok(Command::Ls(None)));
        assert_eq!(parse("Pwd"), Ok(Command::Pwd));
    }

    #[test]
    fn quoted_arguments_keep_their_spaces() {
        assert_eq!(
            parse("get \"my file.txt\""),
            Ok(Command::Get {
                remote: "my file.txt".into(),
                local: None
            })
        );
        assert_eq!(
            parse("mv \"a b\" \"c d\""),
            Ok(Command::Mv {
                from: "a b".into(),
                to: "c d".into()
            })
        );
        assert!(parse("get \"open").is_err());
    }

    #[test]
    fn quote_keeps_the_rest_of_the_line_verbatim() {
        assert_eq!(
            parse("quote SITE CHMOD 755 a b"),
            Ok(Command::Quote("SITE CHMOD 755 a b".into()))
        );
        assert!(parse("quote").is_err());
    }

    #[test]
    fn reports_missing_arguments_and_unknown_commands() {
        assert!(parse("cd").unwrap_err().starts_with("Usage: cd"));
        assert!(parse("mv a").unwrap_err().starts_with("Usage: mv"));
        assert!(parse("frobnicate").unwrap_err().contains("Unknown command"));
        assert!(parse("").is_err());
    }

    #[test]
    fn masks_passwords_however_they_are_typed() {
        assert_eq!(mask_secrets("quote PASS hunter2"), "quote PASS ****");
        assert_eq!(mask_secrets("quote pass hunter2"), "quote pass ****");
        assert_eq!(mask_secrets("PASS hunter2"), "PASS ****");
        assert_eq!(mask_secrets("quote ACCT secret"), "quote ACCT ****");
        assert_eq!(mask_secrets("quote PASS"), "quote PASS ****");
    }

    #[test]
    fn leaves_ordinary_lines_alone() {
        assert_eq!(mask_secrets("quote SITE HELP"), "quote SITE HELP");
        assert_eq!(mask_secrets("get password.txt"), "get password.txt");
        assert_eq!(mask_secrets("ls"), "ls");
    }

    #[test]
    fn refuses_raw_commands_that_would_break_the_session_or_encryption() {
        for raw in [
            "LIST",
            "pasv",
            "RETR a",
            "STOR a",
            "AUTH TLS",
            "ccc",
            "PROT C",
            "EPSV",
            "PORT 1,2,3,4,5,6",
        ] {
            assert!(raw_is_blocked(raw), "{raw}");
        }
        for raw in ["SITE HELP", "NOOP", "FEAT", "STAT", "DELE a"] {
            assert!(!raw_is_blocked(raw), "{raw}");
        }
    }

    #[test]
    fn marks_error_replies_as_warnings() {
        assert_eq!(reply_line(250, "ok").tone, Tone::Dim);
        assert_eq!(reply_line(550, "no").tone, Tone::Warning);
        assert_eq!(reply_line(550, "no").text, "550 no");
    }

    #[test]
    fn resolves_paths_against_the_current_folder() {
        assert_eq!(resolve("/a", "b"), "/a/b");
        assert_eq!(resolve("/a", "/c/d"), "/c/d");
        assert_eq!(file_name_of("/a/b.txt"), "b.txt");
    }

    #[test]
    fn formats_dates_like_ls() {
        assert_eq!(format_date(1_763_461_500_000), "18 Nov");
        assert_eq!(format_date(0), " 1 Jan");
    }
}
