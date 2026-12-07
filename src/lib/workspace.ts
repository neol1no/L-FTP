export type Encryption = "ftps" | "plain" | "sftp";

export interface ServerTab {
  id: string;
  name: string;
  /** Saved servers stay in the tab bar; quick connections do not. */
  pinned: boolean;
  online: boolean;
  connecting: boolean;
  encryption: Encryption;
}

export type WorkspaceView = "files" | "terminal";
