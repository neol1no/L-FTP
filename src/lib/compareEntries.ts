import type { FileEntry } from "./fileEntry";

export type Difference = "only-here" | "newer" | "older" | "size";

/** Times on servers are rounded and kept in other zones, so small gaps do not count. */
const SAME_TIME_MS = 2 * 60 * 1000;

/**
 * How the files in one folder differ from the same names in another folder.
 * Folders are not compared. Files of the same size are taken to be the same.
 */
export function compareEntries(
  mine: readonly FileEntry[],
  theirs: readonly FileEntry[],
): Map<string, Difference> {
  const others = new Map(theirs.map((entry) => [entry.name, entry]));
  const differences = new Map<string, Difference>();
  for (const entry of mine) {
    const other = others.get(entry.name);
    if (other === undefined) {
      differences.set(entry.name, "only-here");
    } else if (
      !entry.isDirectory &&
      !other.isDirectory &&
      entry.size !== other.size
    ) {
      const gap =
        entry.modified && other.modified
          ? entry.modified.getTime() - other.modified.getTime()
          : 0;
      differences.set(
        entry.name,
        gap > SAME_TIME_MS ? "newer" : gap < -SAME_TIME_MS ? "older" : "size",
      );
    }
  }
  return differences;
}

export const DIFFERENCE_LABELS: Record<Difference, string> = {
  "only-here": "Only here",
  newer: "Newer",
  older: "Older",
  size: "Size differs",
};
