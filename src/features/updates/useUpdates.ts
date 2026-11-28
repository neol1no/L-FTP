import { listen } from "@tauri-apps/api/event";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, type UpdateStatus } from "../../lib/api";

export type UpdatePhase =
  "idle" | "checking" | "available" | "installing" | "current" | "failed";

interface Progress {
  downloaded: number;
  total: number | null;
}

interface Preferences {
  loaded: boolean;
  checkForUpdates: boolean;
  installUpdatesAutomatically: boolean;
}

const STARTUP_DELAY_MS = 2500;

function messageOf(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Could not check for updates.";
}

/**
 * Looking for a newer release. It checks once when the app starts, if the
 * setting allows, and installs without asking only when the user chose that.
 */
export function useUpdates(preferences: Preferences) {
  const [phase, setPhase] = useState<UpdatePhase>("idle");
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const startedUp = useRef(false);

  useEffect(() => {
    const unlisten = listen<Progress>("update-progress", ({ payload }) => {
      setProgress(payload);
    });
    return () => {
      void unlisten.then((stop) => {
        stop();
      });
    };
  }, []);

  const install = useCallback(async () => {
    setPhase("installing");
    setProblem(null);
    setProgress(null);
    try {
      await api.installUpdate();
    } catch (error) {
      setProblem(messageOf(error));
      setPhase("failed");
    }
  }, []);

  const check = useCallback(
    async (installWhenFound: boolean) => {
      setPhase("checking");
      setProblem(null);
      try {
        const found = await api.checkForUpdate();
        setStatus(found);
        setDismissed(false);
        if (!found.available) {
          setPhase("current");
        } else if (installWhenFound) {
          await install();
        } else {
          setPhase("available");
        }
      } catch (error) {
        setProblem(messageOf(error));
        setPhase("failed");
      }
    },
    [install],
  );

  const { loaded, checkForUpdates, installUpdatesAutomatically } = preferences;
  useEffect(() => {
    if (!loaded || !checkForUpdates || startedUp.current) {
      return;
    }
    startedUp.current = true;
    const timer = setTimeout(() => {
      void check(installUpdatesAutomatically);
    }, STARTUP_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [loaded, checkForUpdates, installUpdatesAutomatically, check]);

  return {
    phase,
    status,
    problem,
    progress,
    bannerVisible:
      (phase === "available" && !dismissed) || phase === "installing",
    checkNow: () => check(false),
    install,
    dismiss: () => {
      setDismissed(true);
    },
  };
}

export type UpdatesApi = ReturnType<typeof useUpdates>;
