export interface FileEntry {
  name: string;
  isDirectory: boolean;
  /** Size in bytes. Directories have none. */
  size: number | null;
  modified: Date;
}
