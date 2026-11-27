import type { RawEntry } from "./api";

export interface FileEntry {
  name: string;
  isDirectory: boolean;
  /** Size in bytes. Directories have none. */
  size: number | null;
  /** Null when the server did not report a date. */
  modified: Date | null;
}

export function toFileEntry(raw: RawEntry): FileEntry {
  return {
    name: raw.name,
    isDirectory: raw.isDirectory,
    size: raw.size,
    modified: raw.modifiedMs === null ? null : new Date(raw.modifiedMs),
  };
}
