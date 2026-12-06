import { describe, expect, it } from "vitest";
import type { FileEntry } from "./fileEntry";
import { filterEntries, withoutHidden } from "./filterEntries";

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

  it("treats * and ? as a pattern for the whole name", () => {
    expect(filterEntries(entries, "*.css").map((e) => e.name)).toEqual([
      "style.css",
    ]);
    expect(filterEntries(entries, "m?in.js").map((e) => e.name)).toEqual([
      "main.JS",
    ]);
    expect(filterEntries(entries, "*.c").map((e) => e.name)).toEqual([]);
  });

  it("matches a dot in a pattern only as a dot", () => {
    const names = [entry("style.css"), entry("stylexcss")];
    expect(filterEntries(names, "style.c*").map((e) => e.name)).toEqual([
      "style.css",
    ]);
  });
});

describe("withoutHidden", () => {
  it("drops names that start with a dot", () => {
    const all = [entry(".git"), entry("a.txt"), entry(".env")];
    expect(withoutHidden(all).map((e) => e.name)).toEqual(["a.txt"]);
  });
});
