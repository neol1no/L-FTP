import { buildPalette, type ResolvedMode } from "../../lib/themes";
import styles from "./ModePreview.module.css";

interface ModePreviewProps {
  mode: ResolvedMode;
  accent: string;
}

export function ModePreview({ mode, accent }: ModePreviewProps) {
  return (
    <span
      className={styles.preview}
      style={buildPalette(accent, mode)}
      aria-hidden
    >
      <span className={styles.bar}>
        <span className={styles.dot} />
      </span>
    </span>
  );
}
