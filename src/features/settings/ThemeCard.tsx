import { Icon } from "../../components/Icon";
import {
  sphereBackground,
  type ResolvedMode,
  type Theme,
} from "../../lib/themes";
import styles from "./ThemeCard.module.css";

interface ThemeCardProps {
  theme: Theme;
  selected: boolean;
  shownMode: ResolvedMode;
  custom: boolean;
  onSelect: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

const MODES: readonly ResolvedMode[] = ["light", "dark"];

export function ThemeCard({
  theme,
  selected,
  shownMode,
  custom,
  onSelect,
  onDuplicate,
  onDelete,
}: ThemeCardProps) {
  return (
    <div className={styles.card} data-selected={selected}>
      <button
        type="button"
        className={styles.select}
        aria-pressed={selected}
        aria-label={theme.name}
        onClick={onSelect}
      >
        <span className={styles.spheres}>
          {MODES.map((mode) => (
            <span
              key={mode}
              className={styles.sphere}
              data-active={selected && mode === shownMode}
              style={{ background: sphereBackground(theme.accent, mode) }}
            >
              {selected && mode === shownMode ? (
                <span className={styles.badge}>
                  <Icon name={mode === "light" ? "sun" : "moon"} size={10} />
                </span>
              ) : null}
            </span>
          ))}
        </span>
        <span className={styles.name}>{theme.name}</span>
      </button>
      <span className={styles.actions}>
        {custom ? (
          <button
            type="button"
            className={styles.action}
            aria-label={`Delete ${theme.name}`}
            title="Delete"
            onClick={onDelete}
          >
            <Icon name="trash" size={15} />
          </button>
        ) : null}
        <button
          type="button"
          className={styles.action}
          aria-label={`Duplicate ${theme.name}`}
          title="Duplicate"
          onClick={onDuplicate}
        >
          <Icon name="copy" size={15} />
        </button>
      </span>
    </div>
  );
}
