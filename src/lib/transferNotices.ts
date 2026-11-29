import type { TransferInfo } from "./api";

export interface Notice {
  id: number;
  tone: "success" | "problem";
  text: string;
}

/**
 * Messages for transfers that finished or failed since the last look. A
 * transfer is reported once, when its status first becomes done or failed.
 */
export function newNotices(
  previous: ReadonlyMap<number, TransferInfo["status"]>,
  current: readonly TransferInfo[],
): Omit<Notice, "id">[] {
  const notices: Omit<Notice, "id">[] = [];
  for (const transfer of current) {
    const before = previous.get(transfer.id);
    if (before === undefined || before === transfer.status) {
      continue;
    }
    if (transfer.status === "done") {
      notices.push({
        tone: "success",
        text: `${transfer.direction === "upload" ? "Uploaded" : "Downloaded"} ${transfer.name}`,
      });
    } else if (transfer.status === "failed") {
      notices.push({
        tone: "problem",
        text: `${transfer.name} failed${transfer.error ? `: ${transfer.error}` : ""}`,
      });
    }
  }
  return notices;
}
