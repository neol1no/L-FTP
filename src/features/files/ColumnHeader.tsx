import type { SortDirection, SortKey } from "../../lib/sortEntries";
import styles from "./ColumnHeader.module.css";

interface ColumnHeaderProps {
  sortKey: SortKey;
  direction: SortDirection;
  onSort: (key: SortKey) => void;
}

const COLUMNS: readonly { key: SortKey; label: string }[] = [
  { key: "name", label: "Name" },
  { key: "size", label: "Size" },
  { key: "modified", label: "Modified" },
];

export function ColumnHeader({
  sortKey,
  direction,
  onSort,
}: ColumnHeaderProps) {
  const arrow = direction === "ascending" ? "↑" : "↓";
  return (
    <div className={styles.header}>
      {COLUMNS.map(({ key, label }) => {
        const active = key === sortKey;
        return (
          <button
            key={key}
            type="button"
            className={styles.column}
            data-align={key === "name" ? "start" : "end"}
            aria-label={`Sort by ${label.toLowerCase()}`}
            onClick={() => {
              onSort(key);
            }}
          >
            {label}
            {active ? ` ${arrow}` : ""}
          </button>
        );
      })}
    </div>
  );
}
