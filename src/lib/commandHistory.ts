const MAX_ENTRIES = 200;

/** True for lines that carry a password, which are hidden while typed and never remembered. */
export function isSensitiveCommand(line: string): boolean {
  return /^\s*(quote\s+)?(pass|acct)(\s|$)/i.test(line);
}

/** Adds a line as the most recent, dropping repeats and the oldest when full. */
export function pushHistory(
  history: readonly string[],
  line: string,
): string[] {
  const trimmed = line.trim();
  if (trimmed === "" || isSensitiveCommand(trimmed)) {
    return [...history];
  }
  const withoutRepeat =
    history.at(-1) === trimmed ? history.slice(0, -1) : history;
  return [...withoutRepeat, trimmed].slice(-MAX_ENTRIES);
}

export interface HistoryCursor {
  /** Index into the history, or null when the user is typing a new line. */
  index: number | null;
  /** What to show in the input after this step. */
  text: string;
}

/**
 * Steps through history with the arrow keys. Going down past the newest line
 * returns to what the user had typed before they started browsing.
 */
export function stepHistory(
  history: readonly string[],
  cursor: number | null,
  direction: "older" | "newer",
  draft: string,
): HistoryCursor {
  if (history.length === 0) {
    return { index: null, text: draft };
  }
  if (direction === "older") {
    const index =
      cursor === null ? history.length - 1 : Math.max(0, cursor - 1);
    return { index, text: history[index] ?? draft };
  }
  if (cursor === null) {
    return { index: null, text: draft };
  }
  const index = cursor + 1;
  return index >= history.length
    ? { index: null, text: draft }
    : { index, text: history[index] ?? draft };
}
