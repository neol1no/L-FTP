import { describe, expect, it } from "vitest";
import { formatLog, lineTime } from "./consoleLog";

describe("formatLog", () => {
  it("puts the time before each line that has one", () => {
    const at = new Date(2026, 0, 2, 3, 4, 5).getTime();
    expect(lineTime({ text: "a", tone: "plain", at })).toBe("03:04:05");
    expect(
      formatLog([
        { text: "220 Welcome", tone: "dim", at },
        { text: "no time", tone: "plain" },
      ]),
    ).toBe("[03:04:05] 220 Welcome\nno time");
  });
});
