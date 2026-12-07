import { useCallback, useEffect, useState } from "react";
import { api, type Settings } from "../../lib/api";
import {
  applyAppearance,
  cacheAppearance,
  readCachedAppearance,
} from "../../lib/appearance";
import { findTheme } from "../../lib/themes";

export const DEFAULT_SETTINGS: Settings = {
  mode: "dark",
  theme: "lftp",
  customThemes: [],
  bookmarks: [],
  proxy: { kind: "none", host: "", port: 1080 },
  defaultEncryption: "ftps",
  reconnectAutomatically: true,
  keepAliveSeconds: 60,
  concurrentTransfers: 2,
  existingFile: "ask",
  resumeTransfers: true,
  showHiddenFiles: true,
  speedLimitKbps: 0,
  retryAttempts: 2,
  confirmDelete: true,
  confirmUnencrypted: true,
  notifyTransfers: true,
  terminalFontSize: 13,
  checkForUpdates: true,
  installUpdatesAutomatically: false,
};

function prefersLight(): boolean {
  return window.matchMedia("(prefers-color-scheme: light)").matches;
}

function initialSettings(): Settings {
  const cached = readCachedAppearance(localStorage);
  return { ...DEFAULT_SETTINGS, mode: cached.mode, theme: cached.themeId };
}

/**
 * The saved preferences. The theme is applied to the page as soon as it
 * changes, and a copy of it is kept in the browser so the next start paints
 * the right colors before the saved settings arrive.
 */
export function useSettings() {
  const [settings, setSettings] = useState<Settings>(initialSettings);
  const [loaded, setLoaded] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    api.getSettings().then(
      (saved) => {
        setSettings(saved);
        setLoaded(true);
      },
      (error: unknown) => {
        setProblem(
          error instanceof Error ? error.message : "Could not load settings.",
        );
        setLoaded(true);
      },
    );
  }, []);

  const { mode, theme, customThemes } = settings;
  useEffect(() => {
    const appearance = {
      mode,
      themeId: theme,
      accent: findTheme(theme, customThemes).accent,
    };
    const apply = () => {
      applyAppearance(document.documentElement, appearance, prefersLight());
    };
    apply();
    cacheAppearance(localStorage, appearance);
    if (mode !== "system") {
      return;
    }
    const query = window.matchMedia("(prefers-color-scheme: light)");
    query.addEventListener("change", apply);
    return () => {
      query.removeEventListener("change", apply);
    };
  }, [mode, theme, customThemes]);

  const { terminalFontSize } = settings;
  useEffect(() => {
    document.documentElement.style.setProperty(
      "--font-size-terminal",
      `${String(terminalFontSize)}px`,
    );
  }, [terminalFontSize]);

  const update = useCallback(
    async (patch: Partial<Settings>) => {
      const previous = settings;
      const next = { ...settings, ...patch };
      setSettings(next);
      setProblem(null);
      try {
        setSettings(await api.saveSettings(next));
      } catch (error) {
        setSettings(previous);
        setProblem(
          error instanceof Error ? error.message : "Could not save settings.",
        );
      }
    },
    [settings],
  );

  const restoreDefaults = useCallback(
    () => update({ ...DEFAULT_SETTINGS, customThemes: settings.customThemes }),
    [settings.customThemes, update],
  );

  return { settings, loaded, problem, update, restoreDefaults };
}

export type SettingsApi = ReturnType<typeof useSettings>;
