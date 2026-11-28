import { describe, expect, it } from "vitest";
import { breadcrumbs } from "./breadcrumbs";

describe("breadcrumbs", () => {
  it("splits a Windows path into the drive and each folder", () => {
    expect(breadcrumbs("C:\\Users\\Neo\\Downloads")).toEqual([
      { label: "C:", path: "C:\\" },
      { label: "Users", path: "C:\\Users" },
      { label: "Neo", path: "C:\\Users\\Neo" },
      { label: "Downloads", path: "C:\\Users\\Neo\\Downloads" },
    ]);
  });

  it("handles a drive root with or without a trailing slash", () => {
    expect(breadcrumbs("D:\\")).toEqual([{ label: "D:", path: "D:\\" }]);
    expect(breadcrumbs("D:")).toEqual([{ label: "D:", path: "D:\\" }]);
  });

  it("accepts forward slashes in a Windows path", () => {
    expect(breadcrumbs("C:/Projects/site").map((crumb) => crumb.label)).toEqual(
      ["C:", "Projects", "site"],
    );
  });

  it("splits a server path from the root", () => {
    expect(breadcrumbs("/public_html/assets")).toEqual([
      { label: "/", path: "/" },
      { label: "public_html", path: "/public_html" },
      { label: "assets", path: "/public_html/assets" },
    ]);
    expect(breadcrumbs("/")).toEqual([{ label: "/", path: "/" }]);
  });

  it("keeps a network share as one top step", () => {
    expect(breadcrumbs("\\\\files\\share\\docs")).toEqual([
      { label: "\\\\files\\share", path: "\\\\files\\share" },
      { label: "docs", path: "\\\\files\\share\\docs" },
    ]);
  });

  it("treats anything else as a single step", () => {
    expect(breadcrumbs("This PC")).toEqual([
      { label: "This PC", path: "This PC" },
    ]);
    expect(breadcrumbs("")).toEqual([]);
  });
});
