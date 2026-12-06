import { createContext } from "react";

export interface ViewPreferences {
  showHidden: boolean;
  toggleHidden: () => void;
}

export const ViewPreferencesContext = createContext<ViewPreferences>({
  showHidden: true,
  toggleHidden: () => undefined,
});
