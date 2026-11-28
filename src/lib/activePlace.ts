import type { Place } from "./api";

function normalize(path: string): string {
  return path.replace(/\//g, "\\").replace(/\\+$/, "").toLowerCase();
}

/**
 * The shortcut that holds the folder being shown, so the sidebar can mark it.
 * The most specific match wins, so Downloads beats the drive it sits on.
 */
export function activePlace(
  places: readonly Place[],
  currentPath: string | null,
): Place | null {
  if (currentPath === null) {
    return null;
  }
  const current = normalize(currentPath);
  let best: Place | null = null;
  let bestLength = -1;
  for (const place of places) {
    const candidate = normalize(place.path);
    const holds = current === candidate || current.startsWith(`${candidate}\\`);
    if (holds && candidate.length > bestLength) {
      best = place;
      bestLength = candidate.length;
    }
  }
  return best;
}
