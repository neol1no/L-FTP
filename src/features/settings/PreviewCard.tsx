import type { ReactNode } from "react";
import styles from "./PreviewCard.module.css";

interface PreviewCardProps {
  label: string;
  selected: boolean;
  onSelect: () => void;
  children: ReactNode;
}

export function PreviewCard({
  label,
  selected,
  onSelect,
  children,
}: PreviewCardProps) {
  return (
    <button
      type="button"
      className={styles.card}
      aria-pressed={selected}
      onClick={onSelect}
    >
      <span className={styles.frame}>{children}</span>
      <span>{label}</span>
    </button>
  );
}
