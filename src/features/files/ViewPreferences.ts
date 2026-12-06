import { createContext } from "react";
import type { FileEntry } from "../../lib/fileEntry";

export interface ViewPreferences {
  showHidden: boolean;
  toggleHidden: () => void;
  /** Marks files that differ from the same names on the other side. */
  comparing: boolean;
  toggleComparing: () => void;
  /** Tells the app what a pane shows, so the other pane can compare with it. */
  publishEntries: (paneId: string, entries: readonly FileEntry[]) => void;
  /** What the pane on the other side shows, or null when there is none. */
  entriesAcross: (paneId: string) => readonly FileEntry[] | null;
  /** Bookmarks the folder a pane shows. `paneId` is "local" or a session id. */
  addBookmark: (paneId: string, path: string) => void;
}

export const ViewPreferencesContext = createContext<ViewPreferences>({
  showHidden: true,
  toggleHidden: () => undefined,
  comparing: false,
  toggleComparing: () => undefined,
  publishEntries: () => undefined,
  entriesAcross: () => null,
  addBookmark: () => undefined,
});
