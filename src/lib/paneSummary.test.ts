import { describe, expect, it } from "vitest";
import type { FileEntry } from "./fileEntry";
import { describeTransfer, summarizePane } from "./paneSummary";

const file = (name: string, size: number): FileEntry => ({
  name,
  isDirectory: false,
  size,
  modified: new Date(2025, 10, 1),
});
const folder = (name: string): FileEntry => ({
  name,
  isDirectory: true,
  size: null,
  modified: new Date(2025, 10, 1),
});

describe("summarizePane", () => {
  it("counts items when nothing is selected", () => {
    expect(summarizePane(11, [])).toBe("11 items");
    expect(summarizePane(1, [])).toBe("1 item");
  });

  it("reports the selection and the total size of its files", () => {
    const selected = [file("a", 8 * 1024), file("b", 21 * 1024), folder("c")];
    expect(summarizePane(11, selected)).toBe("3 of 11 selected, 29 KB");
  });
});

describe("describeTransfer", () => {
  it("names files", () => {
    expect(describeTransfer("Upload", [file("a", 1), file("b", 1)])).toBe(
      "Upload 2 files",
    );
    expect(describeTransfer("Download", [file("a", 1)])).toBe(
      "Download 1 file",
    );
  });

  it("names items when a folder is included", () => {
    expect(describeTransfer("Upload", [file("a", 1), folder("b")])).toBe(
      "Upload 2 items",
    );
    expect(describeTransfer("Download", [folder("b")])).toBe("Download 1 item");
  });
});
