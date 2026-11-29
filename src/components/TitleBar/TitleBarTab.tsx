import type { ReactNode } from "react";
import styles from "./TitleBarTab.module.css";

interface TitleBarTabProps {
  label: string;
  active: boolean;
  onSelect: () => void;
  leading: ReactNode;
  trailing?: ReactNode;
}

export function TitleBarTab({
  label,
  active,
  onSelect,
  leading,
  trailing,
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
        <span className={styles.label}>{label}</span>
      </button>
      {trailing}
    </div>
  );
}
