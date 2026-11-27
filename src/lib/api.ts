import { invoke } from "@tauri-apps/api/core";
import type { Encryption } from "./workspace";

export interface SavedServer {
  id: string;
  name: string;
  host: string;
  port: number;
  user: string;
  encryption: Encryption;
  startFolder: string;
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

export type ErrorCode =
  | "unreachable"
  | "login_failed"
  | "untrusted_certificate"
  | "encryption_unsupported"
  | "plain_ftp_not_confirmed"
  | "session_not_found"
  | "server_reply"
  | "network"
  | "tls"
  | "storage"
  | "keychain"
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
  listLocal: (path: string | null) =>
    call<LocalDirectory>("list_local", { path }),
};
