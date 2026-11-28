import { describe, expect, it } from "vitest";
import type { FileEntry } from "./fileEntry";
import { filterEntries } from "./filterEntries";

const entry = (name: string): FileEntry => ({
  name,
  isDirectory: false,
  size: 1,
  modified: null,
});

const entries = [entry("Index.html"), entry("style.css"), entry("main.JS")];

describe("filterEntries", () => {
  it("returns everything for an empty query", () => {
    expect(filterEntries(entries, "")).toBe(entries);
    expect(filterEntries(entries, "   ")).toBe(entries);
  });

  it("matches part of a name regardless of case", () => {
    expect(filterEntries(entries, "INDEX").map((e) => e.name)).toEqual([
      "Index.html",
    ]);
    expect(filterEntries(entries, "js").map((e) => e.name)).toEqual([
      "main.JS",
    ]);
  });

  it("returns nothing when nothing matches", () => {
    expect(filterEntries(entries, "zzz")).toEqual([]);
  });
});
