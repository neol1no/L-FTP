import { describe, expect, it } from "vitest";
import { marqueeRows, marqueeSelection } from "./marquee";

describe("marqueeRows", () => {
  it("covers every row between the two points, whichever way it is dragged", () => {
    expect(marqueeRows(10, 100, 34, 20)).toEqual({ first: 0, last: 2 });
    expect(marqueeRows(100, 10, 34, 20)).toEqual({ first: 0, last: 2 });
  });

  it("works far down a scrolled list", () => {
    expect(marqueeRows(3400, 3500, 34, 10_000)).toEqual({
      first: 100,
      last: 102,
    });
  });

  it("stays inside the list when dragged past either end", () => {
    expect(marqueeRows(-50, 50, 34, 5)).toEqual({ first: 0, last: 1 });
    expect(marqueeRows(100, 9999, 34, 5)).toEqual({ first: 2, last: 4 });
  });

  it("touches nothing in an empty list", () => {
    expect(marqueeRows(0, 100, 34, 0)).toBeNull();
  });

  it("touches nothing when the drag starts below the last row and stays there", () => {
    expect(marqueeRows(500, 600, 34, 5)).toBeNull();
  });
});

describe("marqueeSelection", () => {
  const names = ["a", "b", "c", "d", "e"];

  it("selects the rows in the span", () => {
    expect([...marqueeSelection(names, { first: 1, last: 3 }, null)]).toEqual([
      "b",
      "c",
      "d",
    ]);
  });

  it("adds to an earlier selection when asked to keep it", () => {
    const result = marqueeSelection(
      names,
      { first: 3, last: 4 },
      new Set(["a"]),
    );
    expect([...result].sort()).toEqual(["a", "d", "e"]);
  });

  it("selects nothing for an empty span", () => {
    expect(marqueeSelection(names, null, null).size).toBe(0);
  });
});
