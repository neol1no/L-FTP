export type ThemeSetting = "system" | "dark" | "light" | "midnight";
export type ThemeName = "dark" | "light" | "midnight";
export type Accent = "violet" | "blue" | "green" | "orange";

export interface Appearance {
  theme: ThemeSetting;
  accent: Accent;
}

export const DEFAULT_APPEARANCE: Appearance = {
  theme: "dark",
  accent: "violet",
};

const THEMES: readonly ThemeSetting[] = ["system", "dark", "light", "midnight"];
const ACCENTS: readonly Accent[] = ["violet", "blue", "green", "orange"];
const CACHE_KEY = "lftp.appearance";

/** "System" follows the operating system, which is either light or dark. */
export function resolveTheme(
  setting: ThemeSetting,
  systemPrefersLight: boolean,
): ThemeName {
  if (setting === "system") {
    return systemPrefersLight ? "light" : "dark";
  }
  return setting;
}

export function applyAppearance(
  root: HTMLElement,
  appearance: Appearance,
  systemPrefersLight: boolean,
): void {
  root.dataset.theme = resolveTheme(appearance.theme, systemPrefersLight);
  root.dataset.accent = appearance.accent;
}

function isTheme(value: unknown): value is ThemeSetting {
  return THEMES.some((theme) => theme === value);
}

function isAccent(value: unknown): value is Accent {
  return ACCENTS.some((accent) => accent === value);
}

/**
 * The last appearance seen, kept in the browser so the first paint already
 * has the right colors while the saved settings are still loading.
 */
export function readCachedAppearance(
  storage: Pick<Storage, "getItem">,
): Appearance {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(CACHE_KEY) ?? "null");
    if (typeof parsed === "object" && parsed !== null) {
      const { theme, accent } = parsed as Record<string, unknown>;
      return {
        theme: isTheme(theme) ? theme : DEFAULT_APPEARANCE.theme,
        accent: isAccent(accent) ? accent : DEFAULT_APPEARANCE.accent,
      };
    }
  } catch {
    // A missing, blocked or damaged cache just means the defaults are used.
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
    // The cache only speeds up the first paint, so a failure is harmless.
  }
}
