import { invoke } from "@tauri-apps/api/core";

export const windowControls = {
  minimize: () => invoke("minimize_window"),
  toggleMaximize: () => invoke("toggle_maximize_window"),
  close: () => invoke("close_window"),
  startDrag: () => invoke("start_window_drag"),
};
