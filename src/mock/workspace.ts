import type { ConsoleLine, TransferItem } from "../lib/dock";
import type { FileEntry } from "../lib/fileEntry";
import type { ServerTab } from "../lib/workspace";

export const MOCK_NOW = new Date(2025, 10, 22, 23, 0);

const KB = 1024;
const MB = 1024 * KB;

function folder(name: string, modified: Date): FileEntry {
  return { name, isDirectory: true, size: null, modified };
}

function file(name: string, size: number, modified: Date): FileEntry {
  return { name, isDirectory: false, size, modified };
}

export const MOCK_SERVERS: readonly ServerTab[] = [
  { id: "website", name: "My website", online: true, encryption: "ftps" },
  { id: "game", name: "Game server", online: false, encryption: "ftps" },
];

export const MOCK_LOCAL_ENTRIES: readonly FileEntry[] = [
  folder("assets", new Date(2025, 10, 22, 9, 12)),
  folder("fonts", new Date(2025, 10, 12)),
  folder("scripts", new Date(2025, 10, 18)),
  file("index.html", 8 * KB, new Date(2025, 10, 22, 22, 41)),
  file("about.html", 5 * KB, new Date(2025, 10, 20)),
  file("style.css", 21 * KB, new Date(2025, 10, 22, 22, 38)),
  file("main.js", 46 * KB, new Date(2025, 10, 21)),
  file("cover.png", 1.4 * MB, new Date(2025, 10, 20)),
  file("intro.mp4", 38 * MB, new Date(2025, 10, 14)),
  file("package.json", 1 * KB, new Date(2025, 10, 3)),
  file("notes.txt", 2 * KB, new Date(2025, 10, 1)),
];

export const MOCK_REMOTE_ENTRIES: readonly FileEntry[] = [
  folder("assets", new Date(2025, 10, 18)),
  folder("blog", new Date(2025, 10, 9)),
  folder("fonts", new Date(2025, 9, 2)),
  file(".htaccess", 1 * KB, new Date(2025, 9, 2)),
  file("index.html", 7 * KB, new Date(2025, 10, 18)),
  file("about.html", 5 * KB, new Date(2025, 10, 18)),
  file("style.css", 19 * KB, new Date(2025, 10, 18)),
  file("main.js", 44 * KB, new Date(2025, 10, 18)),
  file("favicon.png", 4 * KB, new Date(2025, 9, 2)),
  file("backup.zip", 12 * MB, new Date(2025, 10, 1)),
  file("robots.txt", 1 * KB, new Date(2025, 9, 2)),
];

export const MOCK_CONSOLE_LINES: readonly ConsoleLine[] = [
  { text: "Connected to ftp.example.com, encrypted with TLS", tone: "success" },
  { text: "230 Login successful.", tone: "dim" },
  { text: "public_html › ls", tone: "command" },
  { text: "drwxr-xr-x       -  18 Nov  assets", tone: "plain" },
  { text: "-rw-r--r--    7 KB  18 Nov  index.html", tone: "plain" },
  { text: "-rw-r--r--   19 KB  18 Nov  style.css", tone: "plain" },
  { text: "public_html › put cover.png", tone: "command" },
  { text: "150 Ok to send data.", tone: "dim" },
];

export const MOCK_TRANSFERS: readonly TransferItem[] = [
  {
    id: "1",
    direction: "upload",
    name: "cover.png",
    destination: "public_html",
    bytesDone: 870 * KB,
    bytesTotal: 1.4 * MB,
    secondsLeft: 1,
    status: "active",
  },
  {
    id: "2",
    direction: "download",
    name: "backup.zip",
    destination: "portfolio",
    bytesDone: 3.4 * MB,
    bytesTotal: 12 * MB,
    secondsLeft: 8,
    status: "active",
  },
  {
    id: "3",
    direction: "upload",
    name: "style.css",
    destination: "public_html",
    bytesDone: 21 * KB,
    bytesTotal: 21 * KB,
    secondsLeft: null,
    status: "done",
  },
];

export const MOCK_SHELL_LINES: readonly string[] = [
  "PS C:\\Projects\\portfolio> git status --short",
  " M index.html",
  " M style.css",
  "PS C:\\Projects\\portfolio> npm run build",
  "Build finished in 1.8 s",
];
