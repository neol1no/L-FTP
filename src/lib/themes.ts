export type ColorMode = "system" | "light" | "dark";
export type ResolvedMode = "light" | "dark";

export interface Theme {
  id: string;
  name: string;
  /** A color written as #rrggbb. */
  accent: string;
}

export const DEFAULT_THEME: Theme = {
  id: "lftp",
  name: "L-FTP",
  accent: "#7a5cff",
};

export const BUILT_IN_THEMES: readonly Theme[] = [
  DEFAULT_THEME,
  { id: "graphite", name: "Graphite", accent: "#c4c4ce" },
  { id: "moss", name: "Moss", accent: "#3fae6a" },
  { id: "tide", name: "Tide", accent: "#3d8bff" },
  { id: "copper", name: "Copper", accent: "#e08a4f" },
  { id: "rose", name: "Rose", accent: "#ec5d8f" },
];

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const MAX_NAME_LENGTH = 30;

export function isHexColor(value: unknown): value is string {
  return typeof value === "string" && HEX_COLOR.test(value);
}

export function resolveMode(
  mode: ColorMode,
  systemPrefersLight: boolean,
): ResolvedMode {
  if (mode === "system") {
    return systemPrefersLight ? "light" : "dark";
  }
  return mode;
}

export function findTheme(id: string, custom: readonly Theme[]): Theme {
  const found = [...BUILT_IN_THEMES, ...custom].find(
    (theme) => theme.id === id,
  );
  return found ?? DEFAULT_THEME;
}

function brightnessOf(color: string): number {
  const red = parseInt(color.slice(1, 3), 16);
  const green = parseInt(color.slice(3, 5), 16);
  const blue = parseInt(color.slice(5, 7), 16);
  return (red * 299 + green * 587 + blue * 114) / 1000;
}

/** Dark text on a light accent and white text on a dark one. */
export function readableOn(accent: string): string {
  return brightnessOf(accent) > 160 ? "#111114" : "#ffffff";
}

/** Darkens an accent until white text is readable on it. */
export function forLightMode(accent: string): string {
  let color = accent;
  for (let step = 0; step < 12 && brightnessOf(color) > 140; step += 1) {
    const channels = [1, 3, 5].map((start) =>
      Math.round(parseInt(color.slice(start, start + 2), 16) * 0.92),
    );
    color = `#${channels.map((value) => value.toString(16).padStart(2, "0")).join("")}`;
  }
  return color;
}

function mix(color: string, percent: number, base: string): string {
  return `color-mix(in oklab, ${color} ${String(percent)}%, ${base})`;
}

/**
 * The surface, text and accent colors of a theme. The neutral colors carry only
 * a trace of the accent, so the surfaces stay grey and the accent stands out.
 */
export function buildPalette(
  accent: string,
  mode: ResolvedMode,
): Record<string, string> {
  if (mode === "light") {
    const strong = forLightMode(accent);
    return {
      "--color-background": mix(accent, 2, "#f4f4f7"),
      "--color-panel": "#ffffff",
      "--color-terminal": "#0a0a0c",
      "--color-border": mix(accent, 3, "#e3e3e9"),
      "--color-raised": mix(accent, 2, "#f1f1f5"),
      "--color-raised-border": mix(accent, 4, "#d3d3db"),
      "--color-hover": mix(accent, 3, "#ececf1"),
      "--color-segment-active": mix(accent, 5, "#e6e6ed"),
      "--color-text": "#17171c",
      "--color-text-muted": "#5f5f6b",
      "--color-text-faint": "#9a9aa6",
      "--color-accent": strong,
      "--color-accent-text": strong,
      "--color-on-accent": readableOn(strong),
      "--color-row-selected": mix(accent, 10, "#ffffff"),
    };
  }
  return {
    "--color-background": mix(accent, 2, "#060607"),
    "--color-panel": mix(accent, 2, "#0d0d0f"),
    "--color-terminal": "#0a0a0c",
    "--color-border": mix(accent, 3, "#1f1f23"),
    "--color-raised": mix(accent, 2, "#151518"),
    "--color-raised-border": mix(accent, 4, "#2c2c32"),
    "--color-hover": mix(accent, 3, "#19191d"),
    "--color-segment-active": mix(accent, 4, "#1c1c21"),
    "--color-text": "#f2f2f5",
    "--color-text-muted": "#9a9aa5",
    "--color-text-faint": "#5d5d68",
    "--color-accent": accent,
    "--color-accent-text": mix(accent, 70, "#ffffff"),
    "--color-on-accent": readableOn(accent),
    "--color-row-selected": mix(accent, 10, mix(accent, 2, "#0d0d0f")),
  };
}

/** The ball drawn for one mode of a theme in the theme gallery. */
export function sphereBackground(accent: string, mode: ResolvedMode): string {
  if (mode === "light") {
    return `radial-gradient(circle at 32% 28%, #ffffff 0%, ${mix(accent, 22, "#ffffff")} 55%, ${mix(accent, 55, "#ffffff")} 100%)`;
  }
  return `radial-gradient(circle at 32% 28%, ${mix(accent, 55, "#202026")} 0%, ${mix(accent, 22, "#0a0a0c")} 62%, #050506 100%)`;
}

export interface ThemeProblem {
  message: string;
}

/** Reads a theme someone pasted or loaded from a file. */
export function parseThemeJson(text: string): { theme: Theme } | ThemeProblem {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { message: "This is not valid JSON." };
  }
  if (typeof parsed !== "object" || parsed === null) {
    return { message: "A theme is an object with a name and an accent." };
  }
  const { name, accent } = parsed as Record<string, unknown>;
  if (typeof name !== "string" || !isValidThemeName(name)) {
    return { message: "Give the theme a name of up to 30 characters." };
  }
  if (!isHexColor(accent)) {
    return { message: "Write the accent color as #rrggbb." };
  }
  return { theme: { id: "", name: name.trim(), accent: accent.toLowerCase() } };
}

export function isValidThemeName(name: string): boolean {
  const trimmed = name.trim();
  const hasControlCharacter = Array.from(
    { length: trimmed.length },
    (_, index) => trimmed.charCodeAt(index),
  ).some((code) => code < 32 || code === 127);
  return (
    trimmed.length > 0 &&
    trimmed.length <= MAX_NAME_LENGTH &&
    !hasControlCharacter
  );
}

/** An id for a new custom theme that no other theme uses. */
export function uniqueThemeId(name: string, taken: readonly string[]): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 30) || "theme";
  let id = base;
  let counter = 2;
  while (taken.includes(id)) {
    id = `${base}-${String(counter)}`;
    counter += 1;
  }
  return id;
}
