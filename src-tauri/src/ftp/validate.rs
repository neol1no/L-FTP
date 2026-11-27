//! Checks for text that comes from a server. Anything a server sends is
//! hostile until it passes through here.

const WINDOWS_RESERVED: [&str; 22] = [
    "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
    "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
];

const WINDOWS_ILLEGAL: [char; 7] = ['<', '>', ':', '"', '|', '?', '*'];

#[derive(Debug, PartialEq, Eq)]
pub enum NameError {
    Empty,
    CurrentOrParent,
    PathSeparator,
    ControlCharacter,
    WindowsReserved,
    WindowsIllegal,
    TrailingDotOrSpace,
}

/// Accepts a single file or folder name that is safe to create locally.
///
/// The rules are the strictest of the platforms we target, because a name that
/// is harmless on the server can still escape the download folder or hit a
/// device name on Windows.
pub fn validate_entry_name(name: &str) -> Result<&str, NameError> {
    if name.is_empty() {
        return Err(NameError::Empty);
    }
    if name == "." || name == ".." {
        return Err(NameError::CurrentOrParent);
    }
    if name.contains(['/', '\\']) {
        return Err(NameError::PathSeparator);
    }
    if name.chars().any(char::is_control) {
        return Err(NameError::ControlCharacter);
    }
    if name.contains(WINDOWS_ILLEGAL) {
        return Err(NameError::WindowsIllegal);
    }
    if name.ends_with('.') || name.ends_with(' ') {
        return Err(NameError::TrailingDotOrSpace);
    }
    let stem = name.split('.').next().unwrap_or(name).to_ascii_uppercase();
    if WINDOWS_RESERVED.contains(&stem.trim_end()) {
        return Err(NameError::WindowsReserved);
    }
    Ok(name)
}

/// Rejects text that would let one value become two FTP commands.
pub fn validate_command_argument(argument: &str) -> Result<&str, NameError> {
    if argument
        .chars()
        .any(|c| c == '\r' || c == '\n' || c == '\0')
    {
        return Err(NameError::ControlCharacter);
    }
    Ok(argument)
}

/// Removes control characters and terminal escape sequences so server text
/// cannot move the cursor, change colors or rewrite what the user sees.
pub fn sanitize_display(text: &str) -> String {
    let mut cleaned = String::with_capacity(text.len());
    let mut chars = text.chars().peekable();
    while let Some(c) = chars.next() {
        match c {
            '\u{1b}' => skip_escape_sequence(&mut chars),
            '\t' => cleaned.push(' '),
            c if c.is_control() => {}
            c => cleaned.push(c),
        }
    }
    cleaned
}

fn skip_escape_sequence(chars: &mut std::iter::Peekable<std::str::Chars<'_>>) {
    match chars.peek() {
        Some('[') => {
            chars.next();
            for c in chars.by_ref() {
                if ('\u{40}'..='\u{7e}').contains(&c) {
                    break;
                }
            }
        }
        Some(']') => {
            chars.next();
            while let Some(c) = chars.next() {
                if c == '\u{7}' {
                    break;
                }
                if c == '\u{1b}' && chars.peek() == Some(&'\\') {
                    chars.next();
                    break;
                }
            }
        }
        Some(_) => {
            chars.next();
        }
        None => {}
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_ordinary_names() {
        for name in [
            "index.html",
            ".htaccess",
            "my file (1).txt",
            "résumé.pdf",
            "a.b.c",
        ] {
            assert_eq!(validate_entry_name(name), Ok(name));
        }
    }

    #[test]
    fn rejects_traversal_and_separators() {
        assert_eq!(validate_entry_name(""), Err(NameError::Empty));
        assert_eq!(validate_entry_name(".."), Err(NameError::CurrentOrParent));
        assert_eq!(validate_entry_name("."), Err(NameError::CurrentOrParent));
        assert_eq!(
            validate_entry_name("../etc/passwd"),
            Err(NameError::PathSeparator)
        );
        assert_eq!(validate_entry_name("a/b"), Err(NameError::PathSeparator));
        assert_eq!(
            validate_entry_name("..\\..\\win.ini"),
            Err(NameError::PathSeparator)
        );
    }

    #[test]
    fn rejects_control_characters() {
        assert_eq!(
            validate_entry_name("a\0b"),
            Err(NameError::ControlCharacter)
        );
        assert_eq!(
            validate_entry_name("a\r\nDELE x"),
            Err(NameError::ControlCharacter)
        );
        assert_eq!(
            validate_entry_name("a\u{1b}[2Jb"),
            Err(NameError::ControlCharacter)
        );
    }

    #[test]
    fn rejects_windows_device_names_with_or_without_extension() {
        for name in ["CON", "nul", "Aux.txt", "com1.log", "LPT9"] {
            assert_eq!(
                validate_entry_name(name),
                Err(NameError::WindowsReserved),
                "{name}"
            );
        }
        assert!(validate_entry_name("console.txt").is_ok());
    }

    #[test]
    fn rejects_windows_illegal_characters_and_stream_syntax() {
        assert_eq!(
            validate_entry_name("file:stream"),
            Err(NameError::WindowsIllegal)
        );
        assert_eq!(validate_entry_name("what?"), Err(NameError::WindowsIllegal));
        assert_eq!(validate_entry_name("star*"), Err(NameError::WindowsIllegal));
    }

    #[test]
    fn rejects_trailing_dot_or_space() {
        assert_eq!(
            validate_entry_name("name."),
            Err(NameError::TrailingDotOrSpace)
        );
        assert_eq!(
            validate_entry_name("name "),
            Err(NameError::TrailingDotOrSpace)
        );
    }

    #[test]
    fn command_arguments_cannot_carry_a_second_command() {
        assert!(validate_command_argument("folder/file.txt").is_ok());
        assert!(validate_command_argument("a\r\nDELE b").is_err());
        assert!(validate_command_argument("a\nb").is_err());
        assert!(validate_command_argument("a\0b").is_err());
    }

    #[test]
    fn sanitize_strips_escape_sequences_and_controls() {
        assert_eq!(sanitize_display("\u{1b}[31mred\u{1b}[0m"), "red");
        assert_eq!(sanitize_display("\u{1b}]0;title\u{7}text"), "text");
        assert_eq!(sanitize_display("\u{1b}]0;title\u{1b}\\text"), "text");
        assert_eq!(sanitize_display("a\r\nb\0c\u{7}"), "abc");
        assert_eq!(sanitize_display("a\tb"), "a b");
        assert_eq!(sanitize_display("ünï"), "ünï");
    }

    #[test]
    fn sanitize_survives_truncated_sequences() {
        assert_eq!(sanitize_display("abc\u{1b}"), "abc");
        assert_eq!(sanitize_display("abc\u{1b}[31"), "abc");
        assert_eq!(sanitize_display("abc\u{1b}]unterminated"), "abc");
    }
}
