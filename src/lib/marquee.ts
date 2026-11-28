export interface RowSpan {
  /** Index of the first row touched. */
  first: number;
  /** Index of the last row touched. */
  last: number;
}

/**
 * The rows a drag rectangle touches. Rows have a fixed height, so only the
 * vertical positions in list coordinates (scrolling included) matter.
 */
export function marqueeRows(
  startY: number,
  currentY: number,
  rowHeight: number,
  rowCount: number,
): RowSpan | null {
  if (rowCount === 0 || rowHeight <= 0) {
    return null;
  }
  const top = Math.min(startY, currentY);
  const bottom = Math.max(startY, currentY);
  const first = Math.max(0, Math.floor(top / rowHeight));
  const last = Math.min(rowCount - 1, Math.floor(bottom / rowHeight));
  return first > last ? null : { first, last };
}

/** The names selected by a drag, added to the earlier selection when `keep` is given. */
export function marqueeSelection(
  names: readonly string[],
  span: RowSpan | null,
  keep: ReadonlySet<string> | null,
): Set<string> {
  const selected = new Set(keep ?? []);
  if (span) {
    for (const name of names.slice(span.first, span.last + 1)) {
      selected.add(name);
    }
  }
  return selected;
}
