import type { FileEntry } from "./fileEntry";

export interface DirectoryLocation {
  path: string;
  /** Null at the top of the tree. */
  parent: string | null;
  entries: readonly FileEntry[];
  skipped: number;
}

export type LoadMode = "visit" | "back" | "forward" | "refresh";

export interface DirectoryState {
  location: DirectoryLocation | null;
  status: "loading" | "ready" | "error";
  error: string | null;
  /** Folders left behind by visiting new ones, most recent last. */
  history: readonly string[];
  /** Folders left by going back, most recent last. */
  forward: readonly string[];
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
  forward: [],
};

function nextHistory(
  state: DirectoryState,
  arrived: DirectoryLocation,
  mode: LoadMode,
): Pick<DirectoryState, "history" | "forward"> {
  const left = state.location?.path;
  const moved = left !== undefined && left !== arrived.path;
  switch (mode) {
    case "back":
      return {
        history: state.history.slice(0, -1),
        forward: moved ? [...state.forward, left] : state.forward,
      };
    case "forward":
      return {
        history: moved ? [...state.history, left] : state.history,
        forward: state.forward.slice(0, -1),
      };
    case "visit":
      return moved
        ? { history: [...state.history, left], forward: [] }
        : { history: state.history, forward: state.forward };
    case "refresh":
      return { history: state.history, forward: state.forward };
  }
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
        ...nextHistory(state, action.location, action.mode),
      };
    case "load-failed":
      return { ...state, status: "error", error: action.message };
  }
}
