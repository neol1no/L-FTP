# Security policy

## Reporting a vulnerability

Please do not open a public issue for a security problem.

Report it privately through GitHub: open the repository's Security tab and choose "Report a vulnerability". Include what you found, the steps to reproduce it, the version or commit, and what an attacker could do with it.

You can expect a first reply within a week. We will confirm the problem, work on a fix, and credit you in the fix unless you prefer not to be named.

## Scope

The app treats everything a server sends as hostile, so these are in scope:

- File names or paths from a server that write outside the chosen download folder
- FTP command injection
- Terminal escape sequences or server text that reach the terminal input
- Certificate checks that can be bypassed, or a fallback to plain FTP
- Passwords written to files or logs
- Widened Tauri permissions or a weakened content security policy

Problems in a server you connect to, or in plain FTP itself being unencrypted when you chose it, are out of scope.

## Supported versions

Only the latest commit on `main` is supported. There are no tagged releases yet.
