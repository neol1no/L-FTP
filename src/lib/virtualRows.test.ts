import { describe, expect, it } from "vitest";
import { scrollToReveal, visibleRange } from "./virtualRows";

describe("visibleRange", () => {
  it("covers the viewport and the overscan rows around it", () => {
    expect(visibleRange(0, 340, 34, 10_000, 5)).toEqual({ start: 0, end: 15 });
    expect(visibleRange(3400, 340, 34, 10_000, 5)).toEqual({
      start: 95,
      end: 115,
    });
  });

  it("never goes past either end of the list", () => {
    expect(visibleRange(1_000_000, 340, 34, 100, 5)).toEqual({
      start: 85,
      end: 100,
    });
    expect(visibleRange(-50, 340, 34, 100, 5).start).toBe(0);
  });

  it("renders nothing for an empty list", () => {
    expect(visibleRange(0, 340, 34, 0, 5)).toEqual({ start: 0, end: 0 });
  });

  it("renders only a small window of a very large list", () => {
    const { start, end } = visibleRange(170_000, 400, 34, 10_000, 8);
    expect(end - start).toBeLessThan(40);
  });
});

describe("scrollToReveal", () => {
  it("leaves a row that is fully visible alone", () => {
    expect(scrollToReveal(3, 0, 340, 34)).toBeNull();
  });

  it("scrolls up to a row above the viewport", () => {
    expect(scrollToReveal(2, 200, 340, 34)).toBe(68);
  });

  it("scrolls down just enough to show a row below the viewport", () => {
    expect(scrollToReveal(20, 0, 340, 34)).toBe(374);
  });
});
