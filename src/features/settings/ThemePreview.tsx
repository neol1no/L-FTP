import type { Accent, ThemeName } from "../../lib/appearance";
import styles from "./ThemePreview.module.css";

interface ThemePreviewProps {
  theme: ThemeName;
  accent: Accent;
}

export function ThemePreview({ theme, accent }: ThemePreviewProps) {
  return (
    <div
      className={styles.preview}
      data-theme={theme}
      data-accent={accent}
      aria-hidden
    >
      <div className={styles.titlebar}>
        <span className={styles.tab} />
        <span className={styles.tabAccent} />
      </div>
      <div className={styles.body}>
        <div className={styles.side}>
          <span className={styles.line} />
          <span className={styles.line} />
          <span className={styles.line} />
        </div>
        <div className={styles.rows}>
          <span className={styles.row} />
          <span className={styles.rowSelected} />
          <span className={styles.row} />
        </div>
      </div>
    </div>
  );
}
