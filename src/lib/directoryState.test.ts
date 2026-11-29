import { describe, expect, it } from "vitest";
import {
  directoryReducer,
  INITIAL_DIRECTORY_STATE,
  type DirectoryLocation,
  type DirectoryState,
} from "./directoryState";

const location = (path: string): DirectoryLocation => ({
  path,
  parent: null,
  entries: [],
  skipped: 0,
});

const ready = (path: string, history: string[] = []): DirectoryState => ({
  location: location(path),
  status: "ready",
  error: null,
  history,
  forward: [],
});

describe("directoryReducer", () => {
  it("starts loading with nothing to show", () => {
    expect(INITIAL_DIRECTORY_STATE.status).toBe("loading");
    expect(INITIAL_DIRECTORY_STATE.location).toBeNull();
  });

  it("shows the first folder without recording history", () => {
    const state = directoryReducer(INITIAL_DIRECTORY_STATE, {
      type: "load-succeeded",
      location: location("/"),
      mode: "visit",
    });
    expect(state.status).toBe("ready");
    expect(state.history).toEqual([]);
  });

  it("remembers the folder left behind when visiting another", () => {
    const state = directoryReducer(ready("/"), {
      type: "load-succeeded",
      location: location("/a"),
      mode: "visit",
    });
    expect(state.history).toEqual(["/"]);
    expect(state.location?.path).toBe("/a");
  });

  it("pops history when going back", () => {
    const state = directoryReducer(ready("/a", ["/"]), {
      type: "load-succeeded",
      location: location("/"),
      mode: "back",
    });
    expect(state.history).toEqual([]);
  });

  it("leaves history alone on refresh or when the path did not change", () => {
    const refreshed = directoryReducer(ready("/a", ["/"]), {
      type: "load-succeeded",
      location: location("/a"),
      mode: "refresh",
    });
    expect(refreshed.history).toEqual(["/"]);
    const same = directoryReducer(ready("/a", ["/"]), {
      type: "load-succeeded",
      location: location("/a"),
      mode: "visit",
    });
    expect(same.history).toEqual(["/"]);
  });

  it("keeps the previous folder visible when a load fails", () => {
    const failed = directoryReducer(ready("/a"), {
      type: "load-failed",
      message: "No such folder.",
    });
    expect(failed.status).toBe("error");
    expect(failed.error).toBe("No such folder.");
    expect(failed.location?.path).toBe("/a");
  });

  it("clears the error when a new load starts", () => {
    const failed = directoryReducer(ready("/a"), {
      type: "load-failed",
      message: "x",
    });
    const retrying = directoryReducer(failed, { type: "load-started" });
    expect(retrying.status).toBe("loading");
    expect(retrying.error).toBeNull();
  });
});
