# ftp-client

An open-source FTP and FTPS desktop client with a two-pane file view, a transfer queue, an FTP console and a local terminal. Built with Tauri 2, React and Rust. Windows 10 and 11 first.

This project is at an early stage. Nothing beyond the application scaffold works yet.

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

