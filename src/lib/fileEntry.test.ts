import { describe, expect, it } from "vitest";
import { toFileEntry } from "./fileEntry";

describe("toFileEntry", () => {
  it("converts the backend timestamp to a date", () => {
    const entry = toFileEntry({
      name: "a.txt",
      isDirectory: false,
      size: 5,
      modifiedMs: Date.UTC(2025, 10, 18),
    });
    expect(entry.modified?.toISOString()).toBe("2025-11-18T00:00:00.000Z");
    expect(entry.size).toBe(5);
  });

  it("keeps a missing date as null", () => {
    const entry = toFileEntry({
      name: "dir",
      isDirectory: true,
      size: null,
      modifiedMs: null,
    });
    expect(entry.modified).toBeNull();
    expect(entry.isDirectory).toBe(true);
  });
});
