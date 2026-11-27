export type ConsoleTone = "plain" | "success" | "dim" | "command" | "warning";

export interface ConsoleLine {
  text: string;
  tone: ConsoleTone;
}
