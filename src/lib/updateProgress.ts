/** A whole percent, or null while the size of the download is not known. */
export function downloadPercent(
  downloaded: number,
  total: number | null,
): number | null {
  if (total === null || total <= 0) {
    return null;
  }
  return Math.min(100, Math.round((downloaded / total) * 100));
}
