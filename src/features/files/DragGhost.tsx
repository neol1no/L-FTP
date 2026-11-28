import type { ActiveDrag } from "./usePointerDrag";
import styles from "./DragGhost.module.css";

interface DragGhostProps {
  drag: ActiveDrag;
}

/** The label that follows the pointer while items are dragged. */
export function DragGhost({ drag }: DragGhostProps) {
  return (
    <div
      className={styles.ghost}
      style={{ left: drag.x + 14, top: drag.y + 14 }}
      aria-hidden="true"
    >
      {drag.label}
    </div>
  );
}
