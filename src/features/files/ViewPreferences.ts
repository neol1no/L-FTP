import { createContext } from "react";

export interface ViewPreferences {
  showHidden: boolean;
  toggleHidden: () => void;
  /** Bookmarks the folder a pane shows. `paneId` is "local" or a session id. */
  addBookmark: (paneId: string, path: string) => void;
}

export const ViewPreferencesContext = createContext<ViewPreferences>({
  showHidden: true,
  toggleHidden: () => undefined,
  addBookmark: () => undefined,
});
