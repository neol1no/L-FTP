import type { FileEntry } from "./fileEntry";

export interface DirectoryLocation {
  path: string;
  /** Null at the top of the tree. */
  parent: string | null;
  entries: readonly FileEntry[];
  skipped: number;
}

export type LoadMode = "visit" | "back" | "refresh";

export interface DirectoryState {
  location: DirectoryLocation | null;
  status: "loading" | "ready" | "error";
  error: string | null;
  /** Folders left behind by visiting new ones, most recent last. */
  history: readonly string[];
}

export type DirectoryAction =
  | { type: "load-started" }
  | { type: "load-succeeded"; location: DirectoryLocation; mode: LoadMode }
  | { type: "load-failed"; message: string };

export const INITIAL_DIRECTORY_STATE: DirectoryState = {
  location: null,
  status: "loading",
  error: null,
  history: [],
};

function nextHistory(
  state: DirectoryState,
  arrived: DirectoryLocation,
  mode: LoadMode,
): readonly string[] {
  if (mode === "back") {
    return state.history.slice(0, -1);
  }
  const left = state.location?.path;
  if (mode === "visit" && left !== undefined && left !== arrived.path) {
    return [...state.history, left];
  }
  return state.history;
}

export function directoryReducer(
  state: DirectoryState,
  action: DirectoryAction,
): DirectoryState {
  switch (action.type) {
    case "load-started":
      return { ...state, status: "loading", error: null };
    case "load-succeeded":
      return {
        location: action.location,
        status: "ready",
        error: null,
        history: nextHistory(state, action.location, action.mode),
      };
    case "load-failed":
      return { ...state, status: "error", error: action.message };
  }
}
