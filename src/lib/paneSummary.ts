import type { FileEntry } from "./fileEntry";
import { formatBytes } from "./formatBytes";

function plural(count: number, singular: string, pluralForm: string): string {
  return count === 1 ? singular : pluralForm;
}

export function summarizePane(
  total: number,
  selected: readonly FileEntry[],
): string {
  if (selected.length === 0) {
    return `${String(total)} ${plural(total, "item", "items")}`;
  }
  const bytes = selected.reduce((sum, entry) => sum + (entry.size ?? 0), 0);
  return `${String(selected.length)} of ${String(total)} selected, ${formatBytes(bytes)}`;
}

/** Folders count as items, so the label says "items" as soon as one is selected. */
export function describeTransfer(
  verb: "Upload" | "Download",
  selected: readonly FileEntry[],
): string {
  const hasFolder = selected.some((entry) => entry.isDirectory);
  const noun = hasFolder
    ? plural(selected.length, "item", "items")
    : plural(selected.length, "file", "files");
  return `${verb} ${String(selected.length)} ${noun}`;
}
