import type { ReactNode } from "react";
import styles from "./ModeCard.module.css";

interface ModeCardProps {
  label: string;
  selected: boolean;
  onSelect: () => void;
  children: ReactNode;
}

export function ModeCard({
  label,
  selected,
  onSelect,
  children,
}: ModeCardProps) {
  return (
    <button
      type="button"
      className={styles.card}
      aria-pressed={selected}
      onClick={onSelect}
    >
      {children}
      <span className={styles.label}>{label}</span>
    </button>
  );
}
