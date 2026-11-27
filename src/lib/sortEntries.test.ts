import { describe, expect, it } from "vitest";
import type { FileEntry } from "./fileEntry";
import { sortEntries } from "./sortEntries";

const entry = (name: string, size: number | null, day: number): FileEntry => ({
  name,
  isDirectory: size === null,
  size,
  modified: new Date(2025, 10, day),
});

const entries = [
  entry("b.txt", 10, 3),
  entry("zeta", null, 1),
  entry("a.txt", 30, 2),
  entry("alpha", null, 4),
];

const names = (sorted: FileEntry[]) => sorted.map((item) => item.name);

describe("sortEntries", () => {
  it("lists folders before files when sorting by name", () => {
    expect(names(sortEntries(entries, "name", "ascending"))).toEqual([
      "alpha",
      "zeta",
      "a.txt",
      "b.txt",
    ]);
  });

  it("keeps folders first when descending", () => {
    expect(names(sortEntries(entries, "name", "descending"))).toEqual([
      "zeta",
      "alpha",
      "b.txt",
      "a.txt",
    ]);
  });

  it("sorts files by size", () => {
    expect(names(sortEntries(entries, "size", "descending")).slice(2)).toEqual([
      "a.txt",
      "b.txt",
    ]);
  });

  it("sorts by modified date", () => {
    expect(
      names(sortEntries(entries, "modified", "ascending")).slice(0, 2),
    ).toEqual(["zeta", "alpha"]);
  });

  it("orders numbered names naturally", () => {
    const numbered = [entry("file10.txt", 1, 1), entry("file2.txt", 1, 1)];
    expect(names(sortEntries(numbered, "name", "ascending"))).toEqual([
      "file2.txt",
      "file10.txt",
    ]);
  });

  it("does not modify the input", () => {
    const copy = [...entries];
    sortEntries(entries, "name", "ascending");
    expect(entries).toEqual(copy);
  });
});
