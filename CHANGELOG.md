# Changelog

## Unreleased

- Connect with SFTP. Log in with a password or a private key file, and trust the server's host key the first time you connect. Most things work the same as with FTP, including the transfer queue, resuming, search, permissions and editing. FTP commands in the console are not available over SFTP.
- Send SFTP connections through a SOCKS5 or HTTP proxy, set in Settings.
- Limit the transfer speed and choose how often a transfer retries after a lost connection.
- Unfinished transfers are saved when the app closes. When you connect to the server again you can resume or discard them.
- Hide dot files with the eye button or in Settings, and filter names with wildcards such as `*.log`.
- Search subfolders and measure the size of a folder, on this computer and on servers.
- Change permissions on a server from the right-click menu.
- Edit a server file in your default program. It is uploaded again each time you save.
- Bookmark folders and open them from the sidebar. Put servers into groups.
- Import your servers from FileZilla in Settings, including SFTP sites. Passwords are not copied.
- Compare the two panes. Files that exist only on one side, or differ in size, get a tag.
- The console log shows times and can be copied.

## 0.0.2

### New look

- The whole interface is redesigned: a sidebar with your folders and drives, server tabs in the title bar, a rounded console card with Console and Transfers tabs below the file panes, and frosted menus and dialogs.
- Press Ctrl K to open the connect palette. It lists your saved servers, and typing a host offers to connect to it right away. Quick connect opens a server without saving it.
- Drives show how much free space they have.
- The right-click menu has icons and shows the keyboard shortcuts: Ctrl U upload, Ctrl Shift C copy path, Ctrl Shift N new folder, F5 refresh.
- Back and forward in the title bar move through the folders of the pane you used last.
- The status bar of each pane shows how many items are selected and offers an Upload or Download button.

### Settings and themes

- Settings is now a full page with General, Appearance, Keybindings, Terminal, Notifications, Saved servers, Certificates, Updates and About.
- Pick System, Light or Dark mode and one of six themes, or create, import, duplicate and delete your own.
- Choose the default encryption for new servers, how many files transfer at once, what happens when a file already exists, and whether interrupted transfers resume.
- Turn on automatic reconnecting, set the keep-alive interval, set the terminal font size, and choose whether to be asked before deleting or before using plain FTP.
- Trusted certificates are listed under Certificates, and you can forget any of them.
- A short message appears when a transfer finishes or fails.

### Dragging and dropping

- While you drag files, the folder under the pointer is highlighted and the destination is named.
- Drop files from the server onto an Explorer window or the Desktop to download them there.

### Fixes

- Downloads and uploads work on servers that do not support `EPSV`. They switch to `PASV` instead of failing with "500 Unknown command".
- Resuming a transfer works on servers that do not support `REST`. The transfer starts over instead of failing.
- Downloading no longer fails on servers that reject a restart at the beginning of a file.
- Settings from 0.0.1 are kept, but the old theme choice is reset to the default theme.
