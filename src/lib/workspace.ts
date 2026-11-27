export type Encryption = "ftps" | "plain";

export interface ServerTab {
  id: string;
  name: string;
  online: boolean;
  encryption: Encryption;
}

export type WorkspaceView = "files" | "terminal";
