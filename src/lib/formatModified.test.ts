import { describe, expect, it } from "vitest";
import { formatModified } from "./formatModified";

const now = new Date(2025, 10, 21, 23, 0);

describe("formatModified", () => {
  it("shows the time for today", () => {
    expect(formatModified(new Date(2025, 10, 21, 7, 5), now)).toBe("07:05");
  });

  it("shows Yesterday for the previous calendar day", () => {
    expect(formatModified(new Date(2025, 10, 20, 23, 59), now)).toBe(
      "Yesterday",
    );
  });

  it("shows day and month for older dates", () => {
    expect(formatModified(new Date(2025, 9, 2, 12, 0), now)).toBe("2 Oct");
  });
});

describe("formatModified without a date", () => {
  it("shows nothing", () => {
    expect(formatModified(null, now)).toBe("");
  });
});
