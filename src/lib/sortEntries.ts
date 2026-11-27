import type { FileEntry } from "./fileEntry";

export type SortKey = "name" | "size" | "modified";
export type SortDirection = "ascending" | "descending";

function compareBy(key: SortKey, a: FileEntry, b: FileEntry): number {
  if (key === "size") {
    return (a.size ?? 0) - (b.size ?? 0);
  }
  if (key === "modified") {
    return (a.modified?.getTime() ?? 0) - (b.modified?.getTime() ?? 0);
  }
  return a.name.localeCompare(b.name, undefined, {
    numeric: true,
    sensitivity: "base",
  });
}

/** Folders always come first so a sort never buries them among files. */
export function sortEntries(
  entries: readonly FileEntry[],
  key: SortKey,
  direction: SortDirection,
): FileEntry[] {
  const sign = direction === "ascending" ? 1 : -1;
  return [...entries].sort((a, b) => {
    if (a.isDirectory !== b.isDirectory) {
      return a.isDirectory ? -1 : 1;
    }
    return sign * compareBy(key, a, b) || a.name.localeCompare(b.name);
  });
}
