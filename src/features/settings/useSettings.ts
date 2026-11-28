import { useCallback, useEffect, useState } from "react";
import { api, type Settings } from "../../lib/api";
import {
  applyAppearance,
  cacheAppearance,
  readCachedAppearance,
} from "../../lib/appearance";

const DEFAULT_SETTINGS: Omit<Settings, "theme" | "accent"> = {
  concurrentTransfers: 2,
  checkForUpdates: true,
  installUpdatesAutomatically: false,
};

function prefersLight(): boolean {
  return window.matchMedia("(prefers-color-scheme: light)").matches;
}

function initialSettings(): Settings {
  return { ...DEFAULT_SETTINGS, ...readCachedAppearance(localStorage) };
}

/**
 * The saved preferences. Theme and accent are applied to the page as soon as
 * they change, and a copy is kept in the browser so the next start paints the
 * right colors before the saved settings arrive.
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

  const { theme, accent } = settings;
  useEffect(() => {
    const apply = () => {
      applyAppearance(
        document.documentElement,
        { theme, accent },
        prefersLight(),
      );
    };
    apply();
    cacheAppearance(localStorage, { theme, accent });
    if (theme !== "system") {
      return;
    }
    const query = window.matchMedia("(prefers-color-scheme: light)");
    query.addEventListener("change", apply);
    return () => {
      query.removeEventListener("change", apply);
    };
  }, [theme, accent]);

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

  return { settings, loaded, problem, update };
}

export type SettingsApi = ReturnType<typeof useSettings>;
