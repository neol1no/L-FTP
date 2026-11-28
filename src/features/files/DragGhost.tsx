import type { ActiveDrag } from "./usePointerDrag";
import styles from "./DragGhost.module.css";

interface DragGhostProps {
  drag: ActiveDrag;
}

export function DragGhost({ drag }: DragGhostProps) {
  return (
    <div
      className={styles.ghost}
      style={{ left: drag.x + 14, top: drag.y + 14 }}
      aria-hidden="true"
    >
      <span>{drag.label}</span>
      {drag.destination ? (
        <span className={styles.destination}>{drag.destination}</span>
      ) : null}
    </div>
  );
}
