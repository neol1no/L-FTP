# Contributing

Thanks for helping. This project is a small, readable FTP and FTPS client, and the aim is to keep it that way.

## Before you start

- For a bug, search the open issues first, then open one with the steps to reproduce.
- For a new feature, open an issue before writing code so we can agree on scope. SFTP and SSH, cloud storage, a built-in editor, folder sync, themes, auto-update and localization are out of scope for v1.
- For a security problem, do not open a public issue. Follow [SECURITY.md](SECURITY.md).

## Set up

You need Node.js 24, pnpm, a stable Rust toolchain and the [Tauri prerequisites for Windows](https://v2.tauri.app/start/prerequisites/). Windows 10 and 11 are the supported platforms. Keep platform-specific code isolated so other platforms can follow.

```sh
pnpm install
pnpm tauri dev
```

The Rust integration tests start local FTP servers with Python:

```sh
python -m venv .venv
.venv/Scripts/python -m pip install pyftpdlib pyOpenSSL
```

## Checks

All of these must pass before a pull request is merged. CI runs them on `windows-latest`.

```sh
pnpm lint            # eslint and prettier --check
pnpm typecheck       # tsc --noEmit
pnpm test            # vitest
cargo fmt --check    --manifest-path src-tauri/Cargo.toml
cargo clippy         --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test           --manifest-path src-tauri/Cargo.toml
```

New behavior needs tests. Tests use local servers and dummy values, never real hosts or credentials.

## Code

- Make the smallest change that solves the problem. Keep unrelated refactors out of the same pull request.
- Follow the patterns already in the code. Names should carry the meaning, so prefer a clearer name or a smaller function over a comment.
- Comment why, not what: protocol quirks, server workarounds, security checks and non-obvious trade-offs. No commented-out code and no change history in comments.
- Rust: no `unwrap` or `expect` outside tests and unrecoverable startup. No `unsafe` without discussion. Use typed errors and give them messages that say what happened and what to do.
- TypeScript: strict mode, no `any`, no non-null assertions to silence the compiler. One component per file. Colors and sizes come from the CSS variables in `src/styles/tokens.css`.
- Ask before adding a dependency, and say why it is needed.
- Widening the Tauri capabilities or the content security policy needs a maintainer's approval. A test guards both.

## Security rules

Server data is untrusted.

- Validate every file name and path that comes from a server, and strip control characters from text before showing it.
- Never build an FTP command from text that has not been checked for line breaks.
- Never log or store a password, and never turn off certificate verification.
- Nothing from a server may reach the local terminal's input.

## Commits and pull requests

- One logical change per commit, and every commit builds and passes the checks.
- Use Conventional Commits: `type(scope): summary`. Types are `feat`, `fix`, `refactor`, `test`, `docs`, `build`, `ci` and `chore`. Write the summary in the imperative, lowercase, with no period, in 72 characters or fewer. Add a body only when the reason is not obvious.
- Good: `feat(transfers): resume downloads with REST`
- Bad: `Update files`
- Pull request descriptions are plain and short: what changed, why, and how you checked it. Link the issue.

## Releasing

Releases are built by the `Release` workflow when a tag like `v0.0.1` is pushed. It needs the repository secret `TAURI_SIGNING_PRIVATE_KEY`, the private half of the key whose public half is in `src-tauri/tauri.conf.json`. Keep the private key out of the repository. Before tagging, set the same version in `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`.

## Writing

README text, error messages and UI text are plain and short, in sentence case. No emoji, filler or marketing words.

## License

By contributing you agree that your work is released under the [MIT License](LICENSE).
