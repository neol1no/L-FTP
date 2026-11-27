import { formatBytes, splitBytes } from "./formatBytes";

/** Shares the unit when both sides use the same one: "3.4 of 12 MB". */
export function formatProgress(done: number, total: number): string {
  const doneParts = splitBytes(done);
  const totalParts = splitBytes(total);
  if (doneParts.unit === totalParts.unit) {
    return `${doneParts.value} of ${totalParts.value} ${totalParts.unit}`;
  }
  return `${doneParts.value} ${doneParts.unit} of ${totalParts.value} ${totalParts.unit}`;
}

export function formatTimeLeft(seconds: number): string {
  const rounded = Math.ceil(seconds);
  if (rounded < 60) {
    return `${String(rounded)} s left`;
  }
  if (rounded < 3600) {
    return `${String(Math.ceil(rounded / 60))} min left`;
  }
  return `${String(Math.ceil(rounded / 3600))} h left`;
}

export function formatSpeed(bytesPerSecond: number): string {
  return `${formatBytes(bytesPerSecond)}/s`;
}
