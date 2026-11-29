import {
  DEFAULT_THEME,
  buildPalette,
  isHexColor,
  resolveMode,
  type ColorMode,
} from "./themes";

export interface Appearance {
  mode: ColorMode;
  themeId: string;
  accent: string;
}

export const DEFAULT_APPEARANCE: Appearance = {
  mode: "dark",
  themeId: DEFAULT_THEME.id,
  accent: DEFAULT_THEME.accent,
};

const MODES: readonly ColorMode[] = ["system", "light", "dark"];
const CACHE_KEY = "lftp.appearance.v2";

export function applyAppearance(
  root: HTMLElement,
  appearance: Appearance,
  systemPrefersLight: boolean,
): void {
  const mode = resolveMode(appearance.mode, systemPrefersLight);
  root.dataset.mode = mode;
  for (const [name, value] of Object.entries(
    buildPalette(appearance.accent, mode),
  )) {
    root.style.setProperty(name, value);
  }
}

function isMode(value: unknown): value is ColorMode {
  return MODES.some((mode) => mode === value);
}

/** The last appearance seen, so the first paint has the right colors. */
export function readCachedAppearance(
  storage: Pick<Storage, "getItem">,
): Appearance {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(CACHE_KEY) ?? "null");
    if (typeof parsed === "object" && parsed !== null) {
      const { mode, themeId, accent } = parsed as Record<string, unknown>;
      if (isMode(mode) && typeof themeId === "string" && isHexColor(accent)) {
        return { mode, themeId, accent };
      }
    }
  } catch {
    // A blocked or damaged cache just means the defaults are used.
  }
  return DEFAULT_APPEARANCE;
}

export function cacheAppearance(
  storage: Pick<Storage, "setItem">,
  appearance: Appearance,
): void {
  try {
    storage.setItem(CACHE_KEY, JSON.stringify(appearance));
  } catch {
    // Only the first paint depends on the cache.
  }
}
