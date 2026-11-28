export type PaneKeyAction =
  | "delete"
  | "rename"
  | "refresh"
  | "up"
  | "select-all"
  | "previous"
  | "next"
  | "extend-previous"
  | "extend-next"
  | "first"
  | "last";

interface KeyInput {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}

/** Maps a key press in a file list to what it should do, or null to leave it alone. */
export function paneKeyAction(event: KeyInput): PaneKeyAction | null {
  const command = event.ctrlKey || event.metaKey;
  switch (event.key) {
    case "Delete":
      return "delete";
    case "F2":
      return "rename";
    case "F5":
      return "refresh";
    case "Backspace":
      return "up";
    case "ArrowUp":
      return event.shiftKey ? "extend-previous" : "previous";
    case "ArrowDown":
      return event.shiftKey ? "extend-next" : "next";
    case "Home":
      return "first";
    case "End":
      return "last";
    case "a":
    case "A":
      return command ? "select-all" : null;
    default:
      return null;
  }
}
