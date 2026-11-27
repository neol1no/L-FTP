const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function startOfDay(date: Date): number {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getTime();
}

/** Time for today, "Yesterday", otherwise day and month. */
export function formatModified(modified: Date | null, now: Date): string {
  if (modified === null) {
    return "";
  }
  const dayDifference = Math.round(
    (startOfDay(now) - startOfDay(modified)) / 86_400_000,
  );
  if (dayDifference === 0) {
    const hours = String(modified.getHours()).padStart(2, "0");
    const minutes = String(modified.getMinutes()).padStart(2, "0");
    return `${hours}:${minutes}`;
  }
  if (dayDifference === 1) {
    return "Yesterday";
  }
  return `${String(modified.getDate())} ${MONTHS[modified.getMonth()] ?? ""}`;
}
