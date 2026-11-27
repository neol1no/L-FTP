import { useState } from "react";
import {
  countByFilter,
  filterOf,
  type TransferFilter,
} from "../../lib/transfers";
import type { TransfersApi } from "./useTransfers";
import styles from "./TransfersPanel.module.css";
import { TransferRow } from "./TransferRow";

interface TransfersPanelProps {
  transfers: TransfersApi;
}

const FILTERS: readonly { filter: TransferFilter; label: string }[] = [
  { filter: "active", label: "Active" },
  { filter: "done", label: "Done" },
  { filter: "failed", label: "Failed" },
];

export function TransfersPanel({ transfers }: TransfersPanelProps) {
  const [selected, setSelected] = useState<TransferFilter>("active");
  const counts = countByFilter(transfers.transfers);
  const shown = transfers.transfers.filter(
    (transfer) => filterOf(transfer.status) === selected,
  );

  return (
    <div className={styles.panel}>
      <div
        className={styles.filters}
        role="group"
        aria-label="Filter transfers"
      >
        {FILTERS.map(({ filter, label }) => (
          <button
            key={filter}
            type="button"
            className={styles.filter}
            aria-pressed={selected === filter}
            onClick={() => {
              setSelected(filter);
            }}
          >
            {label} {counts[filter]}
          </button>
        ))}
        {selected === "done" && counts.done > 0 ? (
          <button
            type="button"
            className={styles.filter}
            onClick={transfers.clearFinished}
          >
            Clear
          </button>
        ) : null}
      </div>
      <div className={styles.list}>
        {shown.length === 0 ? (
          <p className={styles.empty}>No {selected} transfers.</p>
        ) : (
          shown.map((transfer) => (
            <TransferRow
              key={transfer.id}
              transfer={transfer}
              onPause={() => {
                transfers.pause(transfer.id);
              }}
              onResume={() => {
                transfers.resume(transfer.id);
              }}
              onCancel={() => {
                transfers.cancel(transfer.id);
              }}
              onRetry={() => {
                transfers.retry(transfer.id);
              }}
            />
          ))
        )}
      </div>
    </div>
  );
}
