import type { FileEntry } from "./fileEntry";

function globToRegExp(pattern: string): RegExp {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  return new RegExp(
    `^${escaped.replace(/\*/g, ".*").replace(/\?/g, ".")}$`,
    "i",
  );
}

/**
 * Keeps entries that match the query. A query with `*` or `?` is a pattern
 * for the whole name, such as `*.log`. Anything else matches part of a name.
 * Case and surrounding spaces do not matter.
 */
export function filterEntries(
  entries: readonly FileEntry[],
  query: string,
): readonly FileEntry[] {
  const needle = query.trim().toLowerCase();
  if (needle === "") {
    return entries;
  }
  if (/[*?]/.test(needle)) {
    const pattern = globToRegExp(needle);
    return entries.filter((entry) => pattern.test(entry.name));
  }
  return entries.filter((entry) => entry.name.toLowerCase().includes(needle));
}

/** Drops names that start with a dot, which are hidden on most servers. */
export function withoutHidden(
  entries: readonly FileEntry[],
): readonly FileEntry[] {
  return entries.filter((entry) => !entry.name.startsWith("."));
}
