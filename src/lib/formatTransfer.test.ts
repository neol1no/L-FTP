import { describe, expect, it } from "vitest";
import { formatProgress, formatSpeed, formatTimeLeft } from "./formatTransfer";

const KB = 1024;
const MB = 1024 * KB;

describe("formatProgress", () => {
  it("shares the unit when both values use it", () => {
    expect(formatProgress(3.4 * MB, 12 * MB)).toBe("3.4 of 12 MB");
  });

  it("keeps both units when they differ", () => {
    expect(formatProgress(870 * KB, 1.4 * MB)).toBe("870 KB of 1.4 MB");
  });
});

describe("formatTimeLeft", () => {
  it("rounds up to whole seconds", () => {
    expect(formatTimeLeft(0.2)).toBe("1 s left");
    expect(formatTimeLeft(8)).toBe("8 s left");
  });

  it("switches to minutes and hours", () => {
    expect(formatTimeLeft(61)).toBe("2 min left");
    expect(formatTimeLeft(7200)).toBe("2 h left");
  });
});

describe("formatSpeed", () => {
  it("appends a per second suffix", () => {
    expect(formatSpeed(1.2 * MB)).toBe("1.2 MB/s");
  });
});
