import type { ConsoleLine } from "./api";

function clock(at: number): string {
  const date = new Date(at);
  return [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

/** The time a line was added, as hours, minutes and seconds. */
export function lineTime(line: ConsoleLine): string {
  return line.at === undefined ? "" : clock(line.at);
}

/** The whole log as plain text, one line per entry with its time in front. */
export function formatLog(lines: readonly ConsoleLine[]): string {
  return lines
    .map((line) => {
      const time = lineTime(line);
      return time === "" ? line.text : `[${time}] ${line.text}`;
    })
    .join("\n");
}
