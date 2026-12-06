import { describe, expect, it } from "vitest";
import { fromOctal, toOctal } from "./permissions";

describe("permissions", () => {
  it("turns bits into octal and back", () => {
    const bits = fromOctal("640");
    expect(bits).toEqual([
      true,
      true,
      false,
      true,
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(toOctal(bits ?? [])).toBe("640");
  });

  it("rejects text that is not three octal digits", () => {
    for (const text of ["", "64", "6400", "689", "rwx"]) {
      expect(fromOctal(text)).toBeNull();
    }
  });
});
