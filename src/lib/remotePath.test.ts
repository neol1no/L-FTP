import { describe, expect, it } from "vitest";
import { baseName, joinPath, parentOf } from "./remotePath";

describe("parentOf", () => {
  it("steps up one folder", () => {
    expect(parentOf("/public_html/assets")).toBe("/public_html");
    expect(parentOf("/public_html/")).toBe("/");
  });

  it("returns the root for a top-level folder", () => {
    expect(parentOf("/public_html")).toBe("/");
  });

  it("has no parent at the root", () => {
    expect(parentOf("/")).toBeNull();
    expect(parentOf("")).toBeNull();
  });
});

describe("joinPath", () => {
  it("adds a single separator", () => {
    expect(joinPath("/a", "b")).toBe("/a/b");
    expect(joinPath("/", "b")).toBe("/b");
    expect(joinPath("/a/", "b")).toBe("/a/b");
  });

  it("uses backslashes for Windows folders", () => {
    expect(joinPath("C:\\Projects", "site")).toBe("C:\\Projects\\site");
    expect(joinPath("C:\\", "site")).toBe("C:\\site");
  });
});

describe("baseName", () => {
  it("returns the last segment of server and Windows paths", () => {
    expect(baseName("/public_html/assets")).toBe("assets");
    expect(baseName("C:\\Projects\\portfolio")).toBe("portfolio");
    expect(baseName("C:\\")).toBe("C:");
    expect(baseName("/")).toBe("/");
  });
});
