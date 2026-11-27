# ftp-client

An open-source FTP and FTPS desktop client with a two-pane file view, a transfer queue, an FTP console and a local terminal. Built with Tauri 2, React and Rust. Windows 10 and 11 first.

This project is under development. Connecting, certificate trust and browsing local and server folders work. Transfers, file operations, the FTP console and the local terminal are not built yet.

## What works

- Saved servers. Passwords are kept in the Windows Credential Manager and never written to files.
- Explicit FTPS (default) and plain FTP. Plain FTP needs a confirmation per server and shows a warning badge.
- Certificate checks. An untrusted certificate shows its host, issuer, expiry and SHA-256 fingerprint. Trust is stored per host and port, and the app asks again if the fingerprint changes.
- Passive mode with EPSV, falling back to PASV. Listings use MLSD, falling back to LIST.
- Keepalive with NOOP, which also gives the latency shown in the server pane.

## Build from source

Requirements: Node.js 24, pnpm, a stable Rust toolchain and the [Tauri prerequisites for Windows](https://v2.tauri.app/start/prerequisites/).

```sh
pnpm install
pnpm tauri dev
```

## Checks

```sh
pnpm lint
pnpm typecheck
pnpm test
cargo fmt --check    --manifest-path src-tauri/Cargo.toml
cargo clippy         --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test           --manifest-path src-tauri/Cargo.toml
```

The Rust integration tests start local FTP servers with Python. Install the test dependencies once:

```sh
python -m venv .venv
.venv/Scripts/python -m pip install pyftpdlib pyOpenSSL
```

The tests use `.venv` when it exists. Set `FTP_TEST_PYTHON` to use another interpreter.

