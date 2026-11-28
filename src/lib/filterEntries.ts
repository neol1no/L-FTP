import type { FileEntry } from "./fileEntry";

/** Keeps entries whose name contains the query, ignoring case and surrounding spaces. */
export function filterEntries(
  entries: readonly FileEntry[],
  query: string,
): readonly FileEntry[] {
  const needle = query.trim().toLowerCase();
  if (needle === "") {
    return entries;
  }
  return entries.filter((entry) => entry.name.toLowerCase().includes(needle));
}
