import { describe, expect, it } from "vitest";
import { isSensitiveCommand, pushHistory, stepHistory } from "./commandHistory";

describe("isSensitiveCommand", () => {
  it("recognizes password commands typed directly or through quote", () => {
    expect(isSensitiveCommand("PASS hunter2")).toBe(true);
    expect(isSensitiveCommand("quote pass hunter2")).toBe(true);
    expect(isSensitiveCommand("  QUOTE ACCT x")).toBe(true);
    expect(isSensitiveCommand("pass")).toBe(true);
  });

  it("leaves ordinary commands alone", () => {
    expect(isSensitiveCommand("get password.txt")).toBe(false);
    expect(isSensitiveCommand("quote PASSIVE")).toBe(false);
    expect(isSensitiveCommand("ls")).toBe(false);
  });
});

describe("pushHistory", () => {
  it("appends lines and skips immediate repeats", () => {
    expect(pushHistory(pushHistory([], "ls"), "ls")).toEqual(["ls"]);
    expect(pushHistory(["ls"], "pwd")).toEqual(["ls", "pwd"]);
  });

  it("never remembers blank or password lines", () => {
    expect(pushHistory(["ls"], "   ")).toEqual(["ls"]);
    expect(pushHistory(["ls"], "quote PASS secret")).toEqual(["ls"]);
  });

  it("keeps only the most recent entries", () => {
    let history: string[] = [];
    for (let index = 0; index < 250; index += 1) {
      history = pushHistory(history, `cmd ${String(index)}`);
    }
    expect(history).toHaveLength(200);
    expect(history.at(-1)).toBe("cmd 249");
  });
});

describe("stepHistory", () => {
  const history = ["ls", "cd site", "pwd"];

  it("walks back from the newest line and stops at the oldest", () => {
    const first = stepHistory(history, null, "older", "draft");
    expect(first).toEqual({ index: 2, text: "pwd" });
    const second = stepHistory(history, first.index, "older", "draft");
    expect(second.text).toBe("cd site");
    const oldest = stepHistory(history, 0, "older", "draft");
    expect(oldest).toEqual({ index: 0, text: "ls" });
  });

  it("returns to the draft after the newest line", () => {
    const newer = stepHistory(history, 2, "newer", "half typed");
    expect(newer).toEqual({ index: null, text: "half typed" });
    expect(stepHistory(history, null, "newer", "half typed").text).toBe(
      "half typed",
    );
  });

  it("does nothing with no history", () => {
    expect(stepHistory([], null, "older", "x")).toEqual({
      index: null,
      text: "x",
    });
  });
});
