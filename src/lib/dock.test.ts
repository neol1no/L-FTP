import { describe, expect, it } from "vitest";
import { transferPercent, type TransferItem } from "./dock";

const transfer = (bytesDone: number, bytesTotal: number): TransferItem => ({
  id: "1",
  direction: "upload",
  name: "cover.png",
  destination: "public_html",
  bytesDone,
  bytesTotal,
  secondsLeft: null,
  status: "active",
});

describe("transferPercent", () => {
  it("rounds to a whole percent", () => {
    expect(transferPercent(transfer(870, 1400))).toBe(62);
  });

  it("is zero for an empty file instead of dividing by zero", () => {
    expect(transferPercent(transfer(0, 0))).toBe(0);
  });
});
