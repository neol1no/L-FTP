import { Channel, invoke } from "@tauri-apps/api/core";
import type { ColorMode, Theme } from "./themes";
import type { Encryption } from "./workspace";

export interface SavedServer {
  id: string;
  name: string;
  host: string;
  port: number;
  user: string;
  encryption: Encryption;
  startFolder: string;
  group: string;
  /** A private key file to log in with, for SFTP. */
  keyPath: string;
  plainFtpConfirmed: boolean;
  hasPassword: boolean;
}

export interface ServerInput {
  id: string | null;
  name: string;
  host: string;
  port: number;
  user: string;
  encryption: Encryption;
  startFolder: string;
  group: string;
  /** A private key file to log in with, for SFTP. */
  keyPath: string;
  plainFtpConfirmed: boolean;
}

export interface RawEntry {
  name: string;
  isDirectory: boolean;
  size: number | null;
  modifiedMs: number | null;
}

export interface RawListing {
  entries: RawEntry[];
  skipped: number;
}

export interface RemoteDirectory {
  path: string;
  listing: RawListing;
}

export interface LocalDirectory {
  path: string;
  parent: string | null;
  listing: RawListing;
}

export interface ConnectedSession {
  sessionId: string;
  serverId: string;
  directory: RemoteDirectory;
  latencyMs: number | null;
  welcome: string | null;
}

export interface CertificateInfo {
  host: string;
  port: number;
  subject: string;
  issuer: string;
  expiresAt: number;
  fingerprintSha256: string;
  reason: string;
}

export type TransferDirection = "upload" | "download";
export type TransferStatus =
  "queued" | "active" | "paused" | "done" | "failed" | "cancelled";

export interface TransferInfo {
  id: number;
  sessionId: string;
  direction: TransferDirection;
  name: string;
  destination: string;
  bytesDone: number;
  bytesTotal: number;
  bytesPerSecond: number;
  status: TransferStatus;
  error: string | null;
}

export interface ProgressUpdate {
  id: number;
  bytesDone: number;
  bytesPerSecond: number;
}

export interface EntrySpec {
  name: string;
  isDirectory: boolean;
  size: number | null;
}

export type Resolution = "overwrite" | "skip" | "rename";

export interface ConflictInfo {
  path: string;
  existingSize: number | null;
  incomingSize: number;
}

export interface PlanSummary {
  planId: string;
  fileCount: number;
  totalBytes: number;
  conflicts: ConflictInfo[];
}

export type ConsoleTone = "plain" | "success" | "dim" | "command" | "warning";

export interface ConsoleLine {
  text: string;
  tone: ConsoleTone;
  /** When the line was added, in milliseconds since 1970. */
  at?: number;
}

export interface ImportSummary {
  imported: number;
  skipped: string[];
}

export interface SavedTransfer {
  serverId: string;
  direction: "upload" | "download";
  localPath: string;
  remotePath: string;
  name: string;
  destination: string;
  bytesTotal: number;
}

export interface SearchHit {
  folder: string;
  name: string;
  isDirectory: boolean;
  size: number | null;
}

export interface SearchResult {
  hits: SearchHit[];
  truncated: boolean;
}

export interface FolderSize {
  bytes: number;
  files: number;
  folders: number;
  truncated: boolean;
}

export interface ConsoleOutput {
  echo: string;
  lines: ConsoleLine[];
  folder: string | null;
}

export type PlaceKind =
  | "thispc"
  | "home"
  | "desktop"
  | "documents"
  | "downloads"
  | "pictures"
  | "music"
  | "videos"
  | "drive";

export interface Place {
  name: string;
  path: string;
  kind: PlaceKind;
  freeBytes: number | null;
}

export type ExistingFilePolicy = "ask" | "overwrite" | "skip" | "keepBoth";

export interface Proxy {
  kind: "none" | "socks5" | "http";
  host: string;
  port: number;
}

export interface Bookmark {
  id: string;
  name: string;
  /** The saved server the folder is on, or null for this computer. */
  serverId: string | null;
  path: string;
}

export interface Settings {
  mode: ColorMode;
  theme: string;
  customThemes: Theme[];
  defaultEncryption: Encryption;
  reconnectAutomatically: boolean;
  keepAliveSeconds: number;
  concurrentTransfers: number;
  existingFile: ExistingFilePolicy;
  bookmarks: Bookmark[];
  proxy: Proxy;
  resumeTransfers: boolean;
  showHiddenFiles: boolean;
  speedLimitKbps: number;
  retryAttempts: number;
  confirmDelete: boolean;
  confirmUnencrypted: boolean;
  notifyTransfers: boolean;
  terminalFontSize: number;
  checkForUpdates: boolean;
  installUpdatesAutomatically: boolean;
}

export interface TrustedCertificate {
  host: string;
  fingerprint: string;
}

export interface UpdateStatus {
  available: boolean;
  currentVersion: string;
  version: string | null;
  notes: string | null;
}

export interface LocalItem {
  parent: string;
  name: string;
  isDirectory: boolean;
  size: number | null;
}

export type ErrorCode =
  | "unreachable"
  | "login_failed"
  | "untrusted_certificate"
  | "encryption_unsupported"
  | "plain_ftp_not_confirmed"
  | "session_not_found"
  | "server_reply"
  | "network"
  | "size_mismatch"
  | "tls"
  | "storage"
  | "keychain"
  | "update_failed"
  | "local"
  | "invalid_input"
  | "unknown";

export class CommandError extends Error {
  constructor(
    message: string,
    readonly code: ErrorCode,
    readonly certificate: CertificateInfo | null,
  ) {
    super(message);
    this.name = "CommandError";
  }
}

function isPayload(value: unknown): value is {
  code: ErrorCode;
  message: string;
  certificate?: CertificateInfo | null;
} {
  return (
    typeof value === "object" &&
    value !== null &&
    "code" in value &&
    "message" in value &&
    typeof value.message === "string"
  );
}

/** Commands reject with the serialized backend error, or a string for IPC failures. */
export function toCommandError(rejection: unknown): CommandError {
  if (isPayload(rejection)) {
    return new CommandError(
      rejection.message,
      rejection.code,
      rejection.certificate ?? null,
    );
  }
  const message =
    typeof rejection === "string" ? rejection : "Something went wrong.";
  return new CommandError(message, "unknown", null);
}

async function call<T>(
  command: string,
  args?: Record<string, unknown>,
): Promise<T> {
  try {
    return await invoke<T>(command, args);
  } catch (rejection) {
    throw toCommandError(rejection);
  }
}

export const api = {
  listServers: () => call<SavedServer[]>("list_servers"),
  saveServer: (server: ServerInput, password: string | null) =>
    call<SavedServer>("save_server", { server, password }),
  deleteServer: (serverId: string) =>
    call<undefined>("delete_server", { serverId }),
  trustCertificate: (certificate: CertificateInfo) =>
    call<undefined>("trust_certificate", {
      host: certificate.host,
      port: certificate.port,
      fingerprint: certificate.fingerprintSha256,
    }),
  connect: (serverId: string, password: string | null) =>
    call<ConnectedSession>("connect", { serverId, password }),
  disconnect: (sessionId: string) =>
    call<undefined>("disconnect", { sessionId }),
  listRemote: (sessionId: string, path: string | null) =>
    call<RemoteDirectory>("list_remote", { sessionId, path }),
  planTransfer: (
    sessionId: string,
    direction: TransferDirection,
    sourceFolder: string,
    targetFolder: string,
    entries: EntrySpec[],
  ) =>
    call<PlanSummary>("plan_transfer", {
      sessionId,
      direction,
      sourceFolder,
      targetFolder,
      entries,
    }),
  startTransferPlan: (planId: string, resolutions: Resolution[]) =>
    call<number[]>("start_transfer_plan", { planId, resolutions }),
  discardTransferPlan: (planId: string) =>
    call<undefined>("discard_transfer_plan", { planId }),
  listTransfers: () => call<TransferInfo[]>("list_transfers"),
  pauseTransfer: (id: number) => call<undefined>("pause_transfer", { id }),
  resumeTransfer: (id: number) => call<undefined>("resume_transfer", { id }),
  cancelTransfer: (id: number) => call<undefined>("cancel_transfer", { id }),
  retryTransfer: (id: number) => call<undefined>("retry_transfer", { id }),
  pauseAllTransfers: () => call<undefined>("pause_all_transfers"),
  resumeAllTransfers: () => call<undefined>("resume_all_transfers"),
  clearFinishedTransfers: () => call<undefined>("clear_finished_transfers"),
  terminalStart: (
    folder: string,
    columns: number,
    rows: number,
    onOutput: (bytes: Uint8Array) => void,
  ) => {
    const output = new Channel<ArrayBuffer>();
    output.onmessage = (data) => {
      onOutput(new Uint8Array(data));
    };
    return call<undefined>("terminal_start", {
      folder,
      columns,
      rows,
      output,
    });
  },
  terminalWrite: (data: string) => call<undefined>("terminal_write", { data }),
  terminalResize: (columns: number, rows: number) =>
    call<undefined>("terminal_resize", { columns, rows }),
  runConsoleCommand: (sessionId: string, line: string, localFolder: string) =>
    call<ConsoleOutput>("run_console_command", {
      sessionId,
      line,
      localFolder,
    }),
  localCreateFolder: (parent: string, name: string) =>
    call<string>("local_create_folder", { parent, name }),
  localRename: (path: string, newName: string) =>
    call<string>("local_rename", { path, newName }),
  localDelete: (folder: string, names: string[]) =>
    call<undefined>("local_delete", { folder, names }),
  describeLocalPaths: (paths: string[]) =>
    call<LocalItem[]>("describe_local_paths", { paths }),
  remoteCreateFolder: (sessionId: string, parent: string, name: string) =>
    call<string>("remote_create_folder", { sessionId, parent, name }),
  remoteRename: (sessionId: string, path: string, newName: string) =>
    call<string>("remote_rename", { sessionId, path, newName }),
  filezillaSitesPath: () => call<string | null>("filezilla_sites_path"),
  importFilezillaSites: (path: string) =>
    call<ImportSummary>("import_filezilla_sites", { path }),
  listSavedTransfers: (serverId: string) =>
    call<SavedTransfer[]>("list_saved_transfers", { serverId }),
  resumeSavedTransfers: (sessionId: string) =>
    call<number>("resume_saved_transfers", { sessionId }),
  discardSavedTransfers: (serverId: string) =>
    call<undefined>("discard_saved_transfers", { serverId }),
  localSearch: (root: string, pattern: string) =>
    call<SearchResult>("local_search", { root, pattern }),
  localFolderSize: (path: string) =>
    call<FolderSize>("local_folder_size", { path }),
  remoteSearch: (sessionId: string, root: string, pattern: string) =>
    call<SearchResult>("remote_search", { sessionId, root, pattern }),
  remoteFolderSize: (sessionId: string, path: string) =>
    call<FolderSize>("remote_folder_size", { sessionId, path }),
  remoteEdit: (sessionId: string, path: string) =>
    call<undefined>("remote_edit", { sessionId, path }),
  remoteChmod: (sessionId: string, paths: string[], mode: number) =>
    call<undefined>("remote_chmod", { sessionId, paths, mode }),
  remoteDelete: (sessionId: string, folder: string, entries: EntrySpec[]) =>
    call<undefined>("remote_delete", { sessionId, folder, entries }),
  checkForUpdate: () => call<UpdateStatus>("check_for_update"),
  installUpdate: () => call<undefined>("install_update"),
  listTrustedCertificates: () =>
    call<TrustedCertificate[]>("list_trusted_certificates"),
  forgetCertificate: (host: string, port: number) =>
    call<undefined>("forget_certificate", { host, port }),
  getSettings: () => call<Settings>("get_settings"),
  saveSettings: (settings: Settings) =>
    call<Settings>("save_settings", { settings }),
  folderUnderCursor: () => call<string | null>("folder_under_cursor"),
  listPlaces: () => call<Place[]>("list_places"),
  listLocal: (path: string | null) =>
    call<LocalDirectory>("list_local", { path }),
};
