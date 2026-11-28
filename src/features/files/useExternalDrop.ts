import { getCurrentWebview } from "@tauri-apps/api/webview";
import { useEffect, useRef } from "react";
import { dropTargetAt, type DropTarget } from "../../lib/dropTarget";

/**
 * Files dragged in from Explorer. Tauri reports them with their real paths,
 * in physical pixels, so the position is scaled to find the pane under it.
 */
export function useExternalDrop(
  onDrop: (paths: string[], target: DropTarget) => void,
  onHover: (paneId: string | null) => void,
) {
  const handlers = useRef({ onDrop, onHover });
  useEffect(() => {
    handlers.current = { onDrop, onHover };
  }, [onDrop, onHover]);

  useEffect(() => {
    const unlisten = getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (payload.type === "leave") {
        handlers.current.onHover(null);
        return;
      }
      const scale = window.devicePixelRatio;
      const target = dropTargetAt(
        payload.position.x / scale,
        payload.position.y / scale,
      );
      if (payload.type === "drop") {
        handlers.current.onHover(null);
        if (target) {
          handlers.current.onDrop(payload.paths, target);
        }
      } else {
        handlers.current.onHover(target?.paneId ?? null);
      }
    });
    return () => {
      void unlisten.then((stop) => {
        stop();
      });
    };
  }, []);
}
