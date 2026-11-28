import { describe, expect, it } from "vitest";
import { downloadPercent } from "./updateProgress";

describe("downloadPercent", () => {
  it("rounds to a whole percent and never passes 100", () => {
    expect(downloadPercent(450, 1000)).toBe(45);
    expect(downloadPercent(1500, 1000)).toBe(100);
  });

  it("is unknown without a size", () => {
    expect(downloadPercent(100, null)).toBeNull();
    expect(downloadPercent(100, 0)).toBeNull();
  });
});
