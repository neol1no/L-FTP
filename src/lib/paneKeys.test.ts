import { describe, expect, it } from "vitest";
import { paneKeyAction } from "./paneKeys";

const press = (key: string, modifiers: Partial<Record<string, boolean>> = {}) =>
  paneKeyAction({
    key,
    ctrlKey: modifiers.ctrlKey ?? false,
    metaKey: modifiers.metaKey ?? false,
    shiftKey: modifiers.shiftKey ?? false,
  });

describe("paneKeyAction", () => {
  it("maps file operation keys", () => {
    expect(press("Delete")).toBe("delete");
    expect(press("F2")).toBe("rename");
    expect(press("F5")).toBe("refresh");
    expect(press("Backspace")).toBe("up");
  });

  it("moves and extends the selection with the arrow keys", () => {
    expect(press("ArrowDown")).toBe("next");
    expect(press("ArrowUp")).toBe("previous");
    expect(press("ArrowDown", { shiftKey: true })).toBe("extend-next");
    expect(press("ArrowUp", { shiftKey: true })).toBe("extend-previous");
    expect(press("Home")).toBe("first");
    expect(press("End")).toBe("last");
  });

  it("maps transfer, copy path and new folder to their shortcuts", () => {
    expect(press("u", { ctrlKey: true })).toBe("transfer");
    expect(press("u")).toBeNull();
    expect(press("C", { ctrlKey: true, shiftKey: true })).toBe("copy-path");
    expect(press("c", { ctrlKey: true })).toBeNull();
    expect(press("N", { ctrlKey: true, shiftKey: true })).toBe("new-folder");
    expect(press("n", { ctrlKey: true })).toBeNull();
  });

  it("selects everything only with Ctrl or Command", () => {
    expect(press("a", { ctrlKey: true })).toBe("select-all");
    expect(press("A", { metaKey: true })).toBe("select-all");
    expect(press("a")).toBeNull();
  });

  it("ignores other keys", () => {
    expect(press("x")).toBeNull();
    expect(press("Enter")).toBeNull();
  });
});
