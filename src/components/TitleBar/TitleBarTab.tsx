import type { ReactNode } from "react";
import styles from "./TitleBarTab.module.css";

interface TitleBarTabProps {
  label: string;
  active: boolean;
  onSelect: () => void;
  leading: ReactNode;
  onClose?: () => void;
}

export function TitleBarTab({
  label,
  active,
  onSelect,
  leading,
  onClose,
}: TitleBarTabProps) {
  return (
    <div className={styles.tab} data-active={active}>
      <button
        type="button"
        className={styles.select}
        aria-pressed={active}
        onClick={onSelect}
      >
        {leading}
        {label}
      </button>
      {onClose ? (
        <button
          type="button"
          className={styles.close}
          aria-label={`Close ${label}`}
          onClick={onClose}
        >
          ×
        </button>
      ) : null}
    </div>
  );
}
