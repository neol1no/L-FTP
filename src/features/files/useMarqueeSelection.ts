import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type RefObject,
} from "react";
import { marqueeRows, marqueeSelection } from "../../lib/marquee";
import { EMPTY_SELECTION, type Selection } from "../../lib/selection";

const START_DISTANCE_PX = 4;
const SCROLL_EDGE_PX = 28;

interface Options {
  listRef: RefObject<HTMLDivElement | null>;
  rowHeight: number;
  names: readonly string[];
  selection: Selection;
  onSelect: (selection: Selection) => void;
}

export interface MarqueeBox {
  top: number;
  height: number;
}

/**
 * Selecting by dragging a box over the rows, the way Explorer does. It starts
 * from empty space or from the size and date columns. The name is what you
 * grab to move files, so a drag from there is left to drag and drop.
 */
export function useMarqueeSelection(options: Options) {
  const [box, setBox] = useState<MarqueeBox | null>(null);
  const suppressClick = useRef(false);
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  const begin = useCallback((event: PointerEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    const list = latest.current.listRef.current;
    if (event.button !== 0 || !list || target.closest("[data-drag-handle]")) {
      return;
    }
    const bounds = list.getBoundingClientRect();
    const toListY = (clientY: number) => clientY - bounds.top + list.scrollTop;
    const startY = toListY(event.clientY);
    const origin = { x: event.clientX, y: event.clientY };
    const additive = event.ctrlKey || event.metaKey;
    const kept = additive ? latest.current.selection.selected : null;
    const startedOnRow = target.closest('[role="option"]') !== null;
    let pointerY = event.clientY;
    let active = false;
    let frame = 0;

    function refresh() {
      const { rowHeight, names, onSelect } = latest.current;
      const currentY = toListY(pointerY);
      setBox({
        top: Math.min(startY, currentY),
        height: Math.abs(currentY - startY),
      });
      const span = marqueeRows(startY, currentY, rowHeight, names.length);
      onSelect({
        selected: marqueeSelection(names, span, kept),
        anchor: names[span?.first ?? 0] ?? null,
      });
    }

    function step() {
      if (!active || !list) {
        return;
      }
      const offset = pointerY - bounds.top;
      if (offset < SCROLL_EDGE_PX) {
        list.scrollTop -= Math.ceil((SCROLL_EDGE_PX - offset) / 3);
      } else if (offset > bounds.height - SCROLL_EDGE_PX) {
        list.scrollTop += Math.ceil(
          (offset - (bounds.height - SCROLL_EDGE_PX)) / 3,
        );
      }
      refresh();
      frame = requestAnimationFrame(step);
    }

    function onMove(move: globalThis.PointerEvent) {
      pointerY = move.clientY;
      if (
        !active &&
        Math.hypot(move.clientX - origin.x, move.clientY - origin.y) >=
          START_DISTANCE_PX
      ) {
        active = true;
        frame = requestAnimationFrame(step);
      }
    }

    function finish() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      cancelAnimationFrame(frame);
      setBox(null);
      if (active) {
        suppressClick.current = true;
        setTimeout(() => {
          suppressClick.current = false;
        }, 0);
      } else if (!startedOnRow && !additive) {
        latest.current.onSelect(EMPTY_SELECTION);
      }
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  }, []);

  const consumeClick = useCallback(() => suppressClick.current, []);

  return { box, begin, consumeClick };
}
