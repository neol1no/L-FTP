export interface Shortcut {
  action: string;
  keys: string;
}

export interface ShortcutGroup {
  title: string;
  shortcuts: readonly Shortcut[];
}

export const SHORTCUT_GROUPS: readonly ShortcutGroup[] = [
  {
    title: "App",
    shortcuts: [
      { action: "Connect to a server", keys: "Ctrl K" },
      { action: "Open settings", keys: "Ctrl ," },
      { action: "Toggle the places sidebar", keys: "Ctrl B" },
    ],
  },
  {
    title: "Files",
    shortcuts: [
      { action: "Open", keys: "Enter" },
      { action: "Upload or download the selection", keys: "Ctrl U" },
      { action: "Copy path", keys: "Ctrl Shift C" },
      { action: "Rename", keys: "F2" },
      { action: "Delete", keys: "Del" },
      { action: "New folder", keys: "Ctrl Shift N" },
      { action: "Refresh", keys: "F5" },
      { action: "Select all", keys: "Ctrl A" },
      { action: "Go up one folder", keys: "Backspace" },
    ],
  },
];
