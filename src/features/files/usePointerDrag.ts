import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import {
  describeDestination,
  dropTargetAt,
  type DropTarget,
} from "../../lib/dropTarget";
import type { DragStart } from "./FilePane";

const DRAG_THRESHOLD_PX = 6;

export interface ActiveDrag {
  label: string;
  x: number;
  y: number;
  hoverPane: string | null;
  destination: string | null;
}

function isOutsideWindow(x: number, y: number): boolean {
  return x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight;
}

function markDropFolder(target: DropTarget | null, element: Element | null) {
  document.querySelectorAll("[data-drop-active]").forEach((marked) => {
    marked.removeAttribute("data-drop-active");
  });
  if (target?.folder) {
    element
      ?.closest("[data-drop-folder]")
      ?.setAttribute("data-drop-active", "");
  }
}

function describeDrag(drag: DragStart): string {
  const [first] = drag.entries;
  return drag.entries.length === 1 && first
    ? first.name
    : `${String(drag.entries.length)} items`;
}

/**
 * Drag and drop between the panes, driven by the pointer. The browser's own
 * drag and drop is off the table because the window has to accept files from
 * Explorer, which takes over drag events on Windows.
 */
export function usePointerDrag(
  onDrop: (drag: DragStart, target: DropTarget) => void,
  onDropOutside: (drag: DragStart) => void,
) {
  const [active, setActive] = useState<ActiveDrag | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const suppressClick = useRef(false);
  const onDropRef = useRef(onDrop);
  const onDropOutsideRef = useRef(onDropOutside);
  useEffect(() => {
    onDropRef.current = onDrop;
    onDropOutsideRef.current = onDropOutside;
  }, [onDrop, onDropOutside]);

  useEffect(
    () => () => {
      stop.current?.();
    },
    [],
  );

  const begin = useCallback((event: PointerEvent, drag: DragStart) => {
    stop.current?.();
    const start = { x: event.clientX, y: event.clientY };
    let started = false;

    function onMove(move: globalThis.PointerEvent) {
      const moved = Math.hypot(move.clientX - start.x, move.clientY - start.y);
      if (!started && moved < DRAG_THRESHOLD_PX) {
        return;
      }
      started = true;
      const target = dropTargetAt(move.clientX, move.clientY);
      markDropFolder(
        target?.paneId === drag.paneId ? null : target,
        document.elementFromPoint(move.clientX, move.clientY),
      );
      setActive({
        label: describeDrag(drag),
        x: move.clientX,
        y: move.clientY,
        hoverPane: target?.paneId ?? null,
        destination: describeDestination(
          drag.paneId,
          target,
          isOutsideWindow(move.clientX, move.clientY),
        ),
      });
    }

    function finish(release: globalThis.PointerEvent | null) {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onKey);
      stop.current = null;
      markDropFolder(null, null);
      setActive(null);
      if (started) {
        suppressClick.current = true;
        // The click that follows a drag arrives before the next task.
        setTimeout(() => {
          suppressClick.current = false;
        }, 0);
        const target = release
          ? dropTargetAt(release.clientX, release.clientY)
          : null;
        if (target) {
          onDropRef.current(drag, target);
        } else if (
          release &&
          isOutsideWindow(release.clientX, release.clientY)
        ) {
          onDropOutsideRef.current(drag);
        }
      }
    }

    function onUp(release: globalThis.PointerEvent) {
      finish(release);
    }
    function onCancel() {
      finish(null);
    }
    function onKey(key: KeyboardEvent) {
      if (key.key === "Escape") {
        finish(null);
      }
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKey);
    stop.current = () => {
      finish(null);
    };
  }, []);

  const consumeClick = useCallback(() => suppressClick.current, []);

  return { active, begin, consumeClick };
}
