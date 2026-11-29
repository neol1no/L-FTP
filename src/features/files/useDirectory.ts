import { useCallback, useEffect, useReducer, useRef } from "react";
import {
  directoryReducer,
  INITIAL_DIRECTORY_STATE,
  type DirectoryLocation,
  type DirectoryState,
  type LoadMode,
} from "../../lib/directoryState";

const RELOAD_DELAY_MS = 300;

type Loader = (path: string | null) => Promise<DirectoryLocation>;

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "Could not load this folder.";
}

/**
 * Keeps one pane's folder, loading state and back history. Only the latest
 * request counts, so a slow reply cannot replace a newer folder.
 */
export function useDirectory(
  load: Loader,
  initial: DirectoryLocation | null,
  startPath: string | null,
  refreshSignal: number,
) {
  const [state, dispatch] = useReducer(
    directoryReducer,
    initial,
    (seed): DirectoryState =>
      seed
        ? { ...INITIAL_DIRECTORY_STATE, location: seed, status: "ready" }
        : INITIAL_DIRECTORY_STATE,
  );
  const latestRequest = useRef(0);

  const run = useCallback(
    async (path: string | null, mode: LoadMode) => {
      const request = ++latestRequest.current;
      dispatch({ type: "load-started" });
      try {
        const location = await load(path);
        if (request === latestRequest.current) {
          dispatch({ type: "load-succeeded", location, mode });
        }
      } catch (error) {
        if (request === latestRequest.current) {
          dispatch({ type: "load-failed", message: messageOf(error) });
        }
      }
    },
    [load],
  );

  useEffect(() => {
    if (initial === null) {
      void run(startPath, "visit");
    }
    // Only the first load is automatic; later loads come from the user.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentPath = state.location?.path ?? startPath;
  const currentPathRef = useRef(currentPath);
  useEffect(() => {
    currentPathRef.current = currentPath;
  }, [currentPath]);

  // Files arriving in the folder change what it contains. Waiting a moment
  // lets a burst of finished transfers cause one reload.
  useEffect(() => {
    if (refreshSignal === 0) {
      return;
    }
    const timer = setTimeout(() => {
      void run(currentPathRef.current, "refresh");
    }, RELOAD_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [refreshSignal, run]);
  const previous = state.history.at(-1);
  const next = state.forward.at(-1);
  const parent = state.location?.parent ?? null;

  return {
    state,
    open: (path: string) => {
      void run(path, "visit");
    },
    refresh: () => {
      void run(currentPath, "refresh");
    },
    goBack:
      previous === undefined
        ? null
        : () => {
            void run(previous, "back");
          },
    goForward:
      next === undefined
        ? null
        : () => {
            void run(next, "forward");
          },
    goUp:
      parent === null
        ? null
        : () => {
            void run(parent, "visit");
          },
  };
}
