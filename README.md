<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/banner-dark.png">
    <source media="(prefers-color-scheme: light)" srcset=".github/assets/banner-light.png">
    <img alt="L-FTP: open-source FTP and FTPS desktop client" src=".github/assets/banner-dark.png" width="100%">
  </picture>
</p>

---

<p align="center">
  <a href="#features">Features</a> ·
  <a href="#built-with">Built with</a> ·
  <a href="#install">Install</a> ·
  <a href="#build-from-source">Build from source</a> ·
  <a href="#security">Security</a> ·
  <a href="#contributing">Contributing</a> ·
  <a href="#license">License</a>
</p>

<!-- PROJECT SHIELDS -->

[![Contributors][contributors-shield]][contributors-url]
[![Forks][forks-shield]][forks-url]
[![Stargazers][stars-shield]][stars-url]
[![Issues][issues-shield]][issues-url]

An open-source FTP, FTPS and SFTP desktop client with a two-pane file view, a transfer queue, an FTP console and a local terminal. Built with Tauri 2, React and Rust. Windows 10 and 11 first.

<p align="center">
  <img alt="The L-FTP main window with a local folder on the left, a server folder on the right and the FTP console below" src=".github/assets/screenshot.png" width="100%">
</p>

<p align="center"><sub>Screenshot with sample files and a made-up server.</sub></p>

## Features

- Saved servers. Passwords are kept in the Windows Credential Manager and never written to files or logs.
- SFTP over SSH, with password or private key login. The host key is shown with its SHA-256 fingerprint and trusted per host and port, and the app asks again if it changes. SFTP connections can go through a SOCKS5 or HTTP proxy. FTP and FTPS cannot, because FTP opens extra connections a proxy cannot follow.
- Explicit FTPS by default, and plain FTP with a per-server confirmation and a warning badge.
- Certificate checks. An untrusted certificate shows its host, issuer, expiry and SHA-256 fingerprint. Trust is stored per host and port, and the app asks again if the fingerprint changes. It never falls back to plain FTP.
- Passive mode with EPSV, falling back to PASV. Listings use MLSD, falling back to LIST.
- Two panes with sorting, filtering, Explorer-style selection, keyboard shortcuts, a context menu, and drag and drop between panes and in from Explorer. Folders with 10,000 entries scroll smoothly because only the visible rows are drawn.
- New folder, rename and delete, locally and on the server.
- A transfer queue with two connections at a time, progress and speed, pause, resume with `REST`, cancel and retry. Downloads go to a `.part` file first, and the final size is checked. Conflicts ask for overwrite, skip or keep both, with an option to apply the answer to all.
- An FTP console per server: `help`, `ls`, `cd`, `pwd`, `get`, `put`, `mkdir`, `rmdir`, `rm`, `mv`, `clear` and `quote`. Passwords are masked.
- A local PowerShell terminal in the local pane's folder. It keeps running when you switch tabs and ends when the app closes.
- A sidebar with your folders and drives, an editable path bar, and back and forward buttons.
- Saved servers pinned as tabs with a connect button each, and a command palette (Ctrl K) to connect, add or edit servers.
- Light, dark or system mode, six built-in themes, and your own themes made or imported from a name and an accent color.
- Settings for encryption defaults, reconnecting, keep-alive, parallel transfers, what to do when a file exists, confirmations and the terminal font size.
- Transfers can be limited to a total speed and retried by themselves after a lost connection. Unfinished transfers are kept when the app closes and can be resumed the next time you connect to that server.
- Wildcard filters such as `*.log`, a hidden files toggle, a search through subfolders, folder sizes, and a compare mode that marks files missing or different on the other side.
- Permissions with `SITE CHMOD`, and editing a server file in the program your system opens it with, uploading it again after each save.
- Bookmarks for folders here and on servers, server groups in the connect list, and an import of FileZilla sites without their passwords.
- A console log with times that can be copied.
- Update checks against signed releases on GitHub. Turn them off, or choose to install without asking, in Settings.

## Built with

- [Tauri 2](https://v2.tauri.app)
- [React](https://react.dev) and TypeScript
- Rust, with [suppaftp](https://github.com/veeso/suppaftp), [russh](https://github.com/Eugeny/russh), Tokio and rustls
- [xterm.js](https://xtermjs.org) and [portable-pty](https://github.com/wezterm/wezterm/tree/main/pty) for the terminal

## Install

Download the installer from the [releases page](https://github.com/neol1no/L-FTP/releases). The current release is a beta. Later versions can be installed from inside the app.

## Build from source

Requirements: Node.js 24, pnpm, a stable Rust toolchain and the [Tauri prerequisites for Windows](https://v2.tauri.app/start/prerequisites/).

```sh
pnpm install
pnpm tauri dev      # run the app
pnpm tauri build    # build the installer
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
.venv/Scripts/python -m pip install pyftpdlib pyOpenSSL asyncssh
```

The tests use `.venv` when it exists. Set `FTP_TEST_PYTHON` to use another interpreter. The terminal tests need PowerShell.

## Security

Everything a server sends is treated as hostile.

- Names with path separators, `..`, control characters, Windows device names or characters Windows forbids are hidden from listings and refused for downloads. A download cannot write outside the chosen folder, and it refuses to go through a link or junction.
- FTP commands are never built from text that contains a line break.
- Terminal escape sequences are stripped from server replies before they are shown.
- Nothing from a server is ever written to the terminal's input.
- The window has the Tauri core permissions only, a strict content security policy, and no file, shell or network plugin. The frontend calls narrow typed commands.
- There is no telemetry. The only request the app makes on its own is the update check, which contacts GitHub and can be turned off in Settings.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems as described in [SECURITY.md](SECURITY.md). Everyone taking part is expected to follow the [code of conduct](CODE_OF_CONDUCT.md).

## License

MIT. See [LICENSE](LICENSE). The brand assets in `assets/brand` are under the same license. The bundled Inter and JetBrains Mono fonts are under the SIL Open Font License, and their licenses are in `src/assets/fonts`.

<!-- MARKDOWN LINKS -->

[contributors-shield]: https://img.shields.io/github/contributors/neol1no/L-FTP.svg?style=for-the-badge
[contributors-url]: https://github.com/neol1no/L-FTP/graphs/contributors
[forks-shield]: https://img.shields.io/github/forks/neol1no/L-FTP.svg?style=for-the-badge
[forks-url]: https://github.com/neol1no/L-FTP/network/members
[stars-shield]: https://img.shields.io/github/stars/neol1no/L-FTP.svg?style=for-the-badge
[stars-url]: https://github.com/neol1no/L-FTP/stargazers
[issues-shield]: https://img.shields.io/github/issues/neol1no/L-FTP.svg?style=for-the-badge
[issues-url]: https://github.com/neol1no/L-FTP/issues
