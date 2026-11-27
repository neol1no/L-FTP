const UNITS = ["B", "KB", "MB", "GB", "TB"] as const;

export function formatBytes(bytes: number): string {
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < UNITS.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  const rounded =
    unitIndex === 0 || value >= 10
      ? Math.round(value)
      : Math.round(value * 10) / 10;
  return `${String(rounded)} ${UNITS[unitIndex] ?? "B"}`;
}
