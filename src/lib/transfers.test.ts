import { describe, expect, it } from "vitest";
import type { TransferInfo } from "./api";
import {
  applyProgress,
  countByFilter,
  filterOf,
  secondsRemaining,
  totalSpeed,
  transferPercent,
  upsertTransfer,
} from "./transfers";

const transfer = (
  id: number,
  overrides: Partial<TransferInfo> = {},
): TransferInfo => ({
  id,
  sessionId: "s",
  direction: "upload",
  name: `file${String(id)}.bin`,
  destination: "public_html",
  bytesDone: 0,
  bytesTotal: 1000,
  bytesPerSecond: 0,
  status: "queued",
  error: null,
  ...overrides,
});

describe("filterOf", () => {
  it("groups waiting, running and paused transfers as active", () => {
    expect(filterOf("queued")).toBe("active");
    expect(filterOf("active")).toBe("active");
    expect(filterOf("paused")).toBe("active");
    expect(filterOf("done")).toBe("done");
    expect(filterOf("failed")).toBe("failed");
  });

  it("does not list cancelled transfers", () => {
    expect(filterOf("cancelled")).toBeNull();
  });
});

describe("countByFilter", () => {
  it("counts each tab", () => {
    const counts = countByFilter([
      transfer(1, { status: "active" }),
      transfer(2, { status: "paused" }),
      transfer(3, { status: "done" }),
      transfer(4, { status: "cancelled" }),
    ]);
    expect(counts).toEqual({ active: 2, done: 1, failed: 0 });
  });
});

describe("upsertTransfer", () => {
  it("appends a new transfer and replaces a known one in place", () => {
    const added = upsertTransfer([transfer(1)], transfer(2));
    expect(added.map((item) => item.id)).toEqual([1, 2]);
    const replaced = upsertTransfer(added, transfer(1, { status: "done" }));
    expect(replaced.map((item) => item.id)).toEqual([1, 2]);
    expect(replaced[0]?.status).toBe("done");
  });

  it("removes a transfer that was cancelled", () => {
    const result = upsertTransfer(
      [transfer(1), transfer(2)],
      transfer(1, { status: "cancelled" }),
    );
    expect(result.map((item) => item.id)).toEqual([2]);
  });
});

describe("applyProgress", () => {
  it("updates only active transfers named in the batch", () => {
    const result = applyProgress(
      [
        transfer(1, { status: "active" }),
        transfer(2, { status: "paused", bytesDone: 5 }),
      ],
      [
        { id: 1, bytesDone: 400, bytesPerSecond: 100 },
        { id: 2, bytesDone: 900, bytesPerSecond: 100 },
      ],
    );
    expect(result[0]).toMatchObject({ bytesDone: 400, bytesPerSecond: 100 });
    expect(result[1]).toMatchObject({ bytesDone: 5, bytesPerSecond: 0 });
  });
});

describe("totalSpeed", () => {
  it("adds up the speed of active transfers only", () => {
    expect(
      totalSpeed([
        transfer(1, { status: "active", bytesPerSecond: 100 }),
        transfer(2, { status: "active", bytesPerSecond: 50 }),
        transfer(3, { status: "paused", bytesPerSecond: 999 }),
      ]),
    ).toBe(150);
  });
});

describe("transferPercent", () => {
  it("rounds to a whole percent and never exceeds 100", () => {
    expect(transferPercent({ bytesDone: 870, bytesTotal: 1400 })).toBe(62);
    expect(transferPercent({ bytesDone: 2000, bytesTotal: 1000 })).toBe(100);
  });

  it("is zero for an empty file instead of dividing by zero", () => {
    expect(transferPercent({ bytesDone: 0, bytesTotal: 0 })).toBe(0);
  });
});

describe("secondsRemaining", () => {
  it("estimates from the current speed", () => {
    const active = transfer(1, {
      status: "active",
      bytesDone: 200,
      bytesTotal: 1000,
      bytesPerSecond: 100,
    });
    expect(secondsRemaining(active)).toBe(8);
  });

  it("has no estimate without a speed or when not running", () => {
    expect(secondsRemaining(transfer(1, { status: "active" }))).toBeNull();
    expect(
      secondsRemaining(transfer(1, { status: "paused", bytesPerSecond: 10 })),
    ).toBeNull();
  });
});
