import { describe, expect, it } from "vitest";
import { EMPTY_SELECTION, selectOnClick } from "./selection";

const names = ["a", "b", "c", "d", "e"];
const plain = { ctrl: false, shift: false };

describe("selectOnClick", () => {
  it("selects only the clicked row on a plain click", () => {
    const first = selectOnClick(EMPTY_SELECTION, names, "b", plain);
    const second = selectOnClick(first, names, "d", plain);
    expect([...second.selected]).toEqual(["d"]);
  });

  it("toggles rows with Ctrl", () => {
    let state = selectOnClick(EMPTY_SELECTION, names, "a", plain);
    state = selectOnClick(state, names, "c", { ctrl: true, shift: false });
    expect([...state.selected]).toEqual(["a", "c"]);
    state = selectOnClick(state, names, "a", { ctrl: true, shift: false });
    expect([...state.selected]).toEqual(["c"]);
  });

  it("selects a range from the anchor with Shift, in either direction", () => {
    const anchored = selectOnClick(EMPTY_SELECTION, names, "d", plain);
    const upward = selectOnClick(anchored, names, "b", {
      ctrl: false,
      shift: true,
    });
    expect([...upward.selected]).toEqual(["b", "c", "d"]);
    expect(upward.anchor).toBe("d");
  });

  it("replaces the previous selection on Shift but keeps it with Ctrl+Shift", () => {
    let state = selectOnClick(EMPTY_SELECTION, names, "a", plain);
    state = selectOnClick(state, names, "e", { ctrl: true, shift: false });
    const replaced = selectOnClick(state, names, "c", {
      ctrl: false,
      shift: true,
    });
    expect([...replaced.selected]).toEqual(["c", "d", "e"]);
    const extended = selectOnClick(state, names, "c", {
      ctrl: true,
      shift: true,
    });
    expect([...extended.selected].sort()).toEqual(["a", "c", "d", "e"]);
  });

  it("treats Shift without an anchor as a plain click", () => {
    const state = selectOnClick(EMPTY_SELECTION, names, "c", {
      ctrl: false,
      shift: true,
    });
    expect([...state.selected]).toEqual(["c"]);
  });

  it("falls back to a plain click when the anchor is no longer visible", () => {
    const state = selectOnClick(
      { selected: new Set(["x"]), anchor: "x" },
      names,
      "c",
      {
        ctrl: false,
        shift: true,
      },
    );
    expect([...state.selected]).toEqual(["c"]);
  });
});
