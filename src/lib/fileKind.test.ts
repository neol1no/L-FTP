import { describe, expect, it } from "vitest";
import { fileBadge } from "./fileKind";

describe("fileBadge", () => {
  it("maps known extensions to a kind and label", () => {
    expect(fileBadge("index.html")).toEqual({ kind: "html", label: "HTML" });
    expect(fileBadge("package.json")).toEqual({
      kind: "script",
      label: "JSON",
    });
    expect(fileBadge("intro.MP4")).toEqual({ kind: "video", label: "MP4" });
  });

  it("falls back to other for unknown extensions", () => {
    expect(fileBadge("backup.zip")).toEqual({ kind: "other", label: "ZIP" });
  });

  it("shows dotfiles and extensionless names as text", () => {
    expect(fileBadge(".htaccess")).toEqual({ kind: "other", label: "TXT" });
    expect(fileBadge("Makefile")).toEqual({ kind: "other", label: "TXT" });
    expect(fileBadge("trailing.")).toEqual({ kind: "other", label: "TXT" });
  });

  it("truncates long extensions to fit the badge", () => {
    expect(fileBadge("archive.tar.gzip").label).toBe("GZIP");
    expect(fileBadge("data.sqlite3").label).toBe("SQLI");
  });
});
