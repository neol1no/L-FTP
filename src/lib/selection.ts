export interface Selection {
  selected: ReadonlySet<string>;
  /** The row a Shift-click range starts from. */
  anchor: string | null;
}

export interface ClickModifiers {
  ctrl: boolean;
  shift: boolean;
}

export const EMPTY_SELECTION: Selection = { selected: new Set(), anchor: null };

/** Applies a row click the way Explorer does: plain, Ctrl toggle, Shift range. */
export function selectOnClick(
  current: Selection,
  visibleNames: readonly string[],
  clicked: string,
  modifiers: ClickModifiers,
): Selection {
  const anchorIndex =
    current.anchor === null ? -1 : visibleNames.indexOf(current.anchor);

  if (modifiers.shift && anchorIndex !== -1) {
    const clickedIndex = visibleNames.indexOf(clicked);
    const range = visibleNames.slice(
      Math.min(anchorIndex, clickedIndex),
      Math.max(anchorIndex, clickedIndex) + 1,
    );
    const base = modifiers.ctrl ? current.selected : new Set<string>();
    return { selected: new Set([...base, ...range]), anchor: current.anchor };
  }

  if (modifiers.ctrl) {
    const toggled = new Set(current.selected);
    if (!toggled.delete(clicked)) {
      toggled.add(clicked);
    }
    return { selected: toggled, anchor: clicked };
  }

  return { selected: new Set([clicked]), anchor: clicked };
}

/** The name one step away from `current` in the visible order, staying inside the list. */
export function stepFrom(
  visibleNames: readonly string[],
  current: string | null,
  step: number,
): string | null {
  if (visibleNames.length === 0) {
    return null;
  }
  const index = current === null ? -1 : visibleNames.indexOf(current);
  if (index === -1) {
    return step > 0
      ? (visibleNames[0] ?? null)
      : (visibleNames[visibleNames.length - 1] ?? null);
  }
  const next = Math.min(visibleNames.length - 1, Math.max(0, index + step));
  return visibleNames[next] ?? null;
}
