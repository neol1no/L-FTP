import { useState } from "react";
import type { TransferItem, TransferStatus } from "../../lib/dock";
import styles from "./TransfersPanel.module.css";
import { TransferRow } from "./TransferRow";

interface TransfersPanelProps {
  transfers: readonly TransferItem[];
}

const FILTERS: readonly { status: TransferStatus; label: string }[] = [
  { status: "active", label: "Active" },
  { status: "done", label: "Done" },
  { status: "failed", label: "Failed" },
];

export function TransfersPanel({ transfers }: TransfersPanelProps) {
  const [filter, setFilter] = useState<TransferStatus>("active");
  const shown = transfers.filter((transfer) => transfer.status === filter);

  return (
    <div className={styles.panel}>
      <div
        className={styles.filters}
        role="group"
        aria-label="Filter transfers"
      >
        {FILTERS.map(({ status, label }) => (
          <button
            key={status}
            type="button"
            className={styles.filter}
            aria-pressed={filter === status}
            onClick={() => {
              setFilter(status);
            }}
          >
            {label}{" "}
            {transfers.filter((transfer) => transfer.status === status).length}
          </button>
        ))}
      </div>
      <div className={styles.list}>
        {shown.length === 0 ? (
          <p className={styles.empty}>No {filter} transfers.</p>
        ) : (
          shown.map((transfer) => (
            <TransferRow key={transfer.id} transfer={transfer} />
          ))
        )}
      </div>
    </div>
  );
}
