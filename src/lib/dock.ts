export type TransferDirection = "upload" | "download";
export type TransferStatus = "active" | "done" | "failed";

export interface TransferItem {
  id: string;
  direction: TransferDirection;
  name: string;
  destination: string;
  bytesDone: number;
  bytesTotal: number;
  secondsLeft: number | null;
  status: TransferStatus;
}

export type ConsoleTone = "plain" | "success" | "dim" | "command" | "warning";

export interface ConsoleLine {
  text: string;
  tone: ConsoleTone;
}

export function transferPercent(transfer: TransferItem): number {
  if (transfer.bytesTotal === 0) {
    return 0;
  }
  return Math.round((transfer.bytesDone / transfer.bytesTotal) * 100);
}
