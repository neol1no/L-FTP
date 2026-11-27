import type { ProgressUpdate, TransferInfo, TransferStatus } from "./api";

export type TransferFilter = "active" | "done" | "failed";

/** Which tab a transfer belongs to. Cancelled transfers are not listed at all. */
export function filterOf(status: TransferStatus): TransferFilter | null {
  switch (status) {
    case "queued":
    case "active":
    case "paused":
      return "active";
    case "done":
      return "done";
    case "failed":
      return "failed";
    case "cancelled":
      return null;
  }
}

export function countByFilter(
  transfers: readonly TransferInfo[],
): Record<TransferFilter, number> {
  const counts: Record<TransferFilter, number> = {
    active: 0,
    done: 0,
    failed: 0,
  };
  for (const transfer of transfers) {
    const filter = filterOf(transfer.status);
    if (filter !== null) {
      counts[filter] += 1;
    }
  }
  return counts;
}

/** Adds or replaces a transfer, and drops it when it was cancelled. */
export function upsertTransfer(
  transfers: readonly TransferInfo[],
  incoming: TransferInfo,
): TransferInfo[] {
  const without = transfers.filter((transfer) => transfer.id !== incoming.id);
  if (incoming.status === "cancelled") {
    return without;
  }
  const index = transfers.findIndex((transfer) => transfer.id === incoming.id);
  if (index === -1) {
    return [...without, incoming];
  }
  return transfers.map((transfer) =>
    transfer.id === incoming.id ? incoming : transfer,
  );
}

export function applyProgress(
  transfers: readonly TransferInfo[],
  updates: readonly ProgressUpdate[],
): TransferInfo[] {
  const byId = new Map(updates.map((update) => [update.id, update]));
  return transfers.map((transfer) => {
    const update = byId.get(transfer.id);
    return update && transfer.status === "active"
      ? {
          ...transfer,
          bytesDone: update.bytesDone,
          bytesPerSecond: update.bytesPerSecond,
        }
      : transfer;
  });
}

export function totalSpeed(transfers: readonly TransferInfo[]): number {
  return transfers
    .filter((transfer) => transfer.status === "active")
    .reduce((sum, transfer) => sum + transfer.bytesPerSecond, 0);
}

export function transferPercent(
  transfer: Pick<TransferInfo, "bytesDone" | "bytesTotal">,
): number {
  if (transfer.bytesTotal === 0) {
    return 0;
  }
  return Math.min(
    100,
    Math.round((transfer.bytesDone / transfer.bytesTotal) * 100),
  );
}

/** Null until there is a speed to base the estimate on. */
export function secondsRemaining(transfer: TransferInfo): number | null {
  if (transfer.status !== "active" || transfer.bytesPerSecond <= 0) {
    return null;
  }
  return (transfer.bytesTotal - transfer.bytesDone) / transfer.bytesPerSecond;
}
