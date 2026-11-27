import { describe, expect, it } from "vitest";
import { fromLocal, fromRemote } from "./locations";

const listing = {
  entries: [{ name: "a.txt", isDirectory: false, size: 3, modifiedMs: null }],
  skipped: 2,
};

describe("fromRemote", () => {
  it("derives the parent from the server path", () => {
    const location = fromRemote({ path: "/public_html/assets", listing });
    expect(location.parent).toBe("/public_html");
    expect(location.entries[0]?.name).toBe("a.txt");
    expect(location.skipped).toBe(2);
  });

  it("has no parent at the root", () => {
    expect(fromRemote({ path: "/", listing }).parent).toBeNull();
  });
});

describe("fromLocal", () => {
  it("uses the parent the backend reported", () => {
    const location = fromLocal({
      path: "C:\\Projects\\portfolio",
      parent: "C:\\Projects",
      listing,
    });
    expect(location.parent).toBe("C:\\Projects");
  });
});
