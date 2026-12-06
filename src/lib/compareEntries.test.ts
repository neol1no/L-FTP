import { describe, expect, it } from "vitest";
import { compareEntries } from "./compareEntries";
import type { FileEntry } from "./fileEntry";

const file = (name: string, size: number, minute = 0): FileEntry => ({
  name,
  isDirectory: false,
  size,
  modified: new Date(2026, 0, 1, 12, minute),
});

describe("compareEntries", () => {
  it("marks names the other folder lacks", () => {
    expect(
      compareEntries([file("a", 1), file("b", 1)], [file("b", 1)]),
    ).toEqual(new Map([["a", "only-here"]]));
  });

  it("treats files of the same size as the same, whatever the time", () => {
    expect(compareEntries([file("a", 5, 0)], [file("a", 5, 30)]).size).toBe(0);
  });

  it("says which side is newer when the sizes differ", () => {
    expect(compareEntries([file("a", 5, 30)], [file("a", 6, 0)]).get("a")).toBe(
      "newer",
    );
    expect(compareEntries([file("a", 5, 0)], [file("a", 6, 30)]).get("a")).toBe(
      "older",
    );
  });

  it("falls back to a size difference when the times are close or unknown", () => {
    expect(compareEntries([file("a", 5, 0)], [file("a", 6, 1)]).get("a")).toBe(
      "size",
    );
    const undated: FileEntry = { ...file("a", 5), modified: null };
    expect(compareEntries([undated], [file("a", 6)]).get("a")).toBe("size");
  });

  it("does not compare folders", () => {
    const folder = (name: string): FileEntry => ({
      name,
      isDirectory: true,
      size: null,
      modified: null,
    });
    expect(compareEntries([folder("d")], [folder("d")]).size).toBe(0);
  });
});
