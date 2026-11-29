import { describe, expect, it } from "vitest";
import type { TransferInfo } from "./api";
import { newNotices } from "./transferNotices";

function transfer(
  id: number,
  status: TransferInfo["status"],
  extra: Partial<TransferInfo> = {},
): TransferInfo {
  return {
    id,
    sessionId: "s",
    direction: "download",
    name: `file-${String(id)}.txt`,
    destination: "C:\\x",
    bytesDone: 0,
    bytesTotal: 10,
    bytesPerSecond: 0,
    status,
    error: null,
    ...extra,
  };
}

describe("newNotices", () => {
  it("reports a transfer that just finished", () => {
    const notices = newNotices(new Map([[1, "active"]]), [transfer(1, "done")]);
    expect(notices).toEqual([
      { tone: "success", text: "Downloaded file-1.txt" },
    ]);
  });

  it("says why a transfer failed", () => {
    const notices = newNotices(new Map([[1, "active"]]), [
      transfer(1, "failed", { error: "Disk full" }),
    ]);
    expect(notices[0]?.tone).toBe("problem");
    expect(notices[0]?.text).toContain("Disk full");
  });

  it("stays quiet for transfers it has not seen change", () => {
    expect(newNotices(new Map(), [transfer(1, "done")])).toEqual([]);
    expect(newNotices(new Map([[1, "done"]]), [transfer(1, "done")])).toEqual(
      [],
    );
    expect(
      newNotices(new Map([[1, "queued"]]), [transfer(1, "active")]),
    ).toEqual([]);
  });
});
