export interface RowRange {
  /** First row to render. */
  start: number;
  /** One past the last row to render. */
  end: number;
}

/**
 * Which rows of a fixed-height list are on screen, plus a few spare rows on
 * each side so scrolling does not show gaps.
 */
export function visibleRange(
  scrollTop: number,
  viewportHeight: number,
  rowHeight: number,
  rowCount: number,
  overscan: number,
): RowRange {
  if (rowCount === 0 || rowHeight <= 0) {
    return { start: 0, end: 0 };
  }
  const furthest = Math.max(0, rowCount * rowHeight - viewportHeight);
  const scrolled = Math.min(Math.max(0, scrollTop), furthest);
  const first = Math.floor(scrolled / rowHeight);
  const last = Math.ceil((scrolled + viewportHeight) / rowHeight);
  return {
    start: Math.min(rowCount, Math.max(0, first - overscan)),
    end: Math.min(rowCount, last + overscan),
  };
}

/** The scroll position that brings a row fully into view, or null if it already is. */
export function scrollToReveal(
  index: number,
  scrollTop: number,
  viewportHeight: number,
  rowHeight: number,
): number | null {
  const top = index * rowHeight;
  const bottom = top + rowHeight;
  if (top < scrollTop) {
    return top;
  }
  if (bottom > scrollTop + viewportHeight) {
    return bottom - viewportHeight;
  }
  return null;
}
