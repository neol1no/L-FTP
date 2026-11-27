import { Icon } from "../../components/Icon";
import { IconButton } from "../../components/IconButton/IconButton";
import type { TransferInfo } from "../../lib/api";
import { formatProgress, formatTimeLeft } from "../../lib/formatTransfer";
import { secondsRemaining, transferPercent } from "../../lib/transfers";
import styles from "./TransferRow.module.css";

interface TransferRowProps {
  transfer: TransferInfo;
  onPause: () => void;
  onResume: () => void;
  onCancel: () => void;
  onRetry: () => void;
}

function statusText(transfer: TransferInfo): string {
  switch (transfer.status) {
    case "queued":
      return "Waiting";
    case "paused":
      return "Paused";
    case "done":
      return "Done";
    case "failed":
      return transfer.error ?? "Failed";
    case "active": {
      const seconds = secondsRemaining(transfer);
      return seconds === null ? "" : formatTimeLeft(seconds);
    }
    case "cancelled":
      return "";
  }
}

export function TransferRow({
  transfer,
  onPause,
  onResume,
  onCancel,
  onRetry,
}: TransferRowProps) {
  const percent = transferPercent(transfer);
  const directionLabel =
    transfer.direction === "upload" ? "Uploading" : "Downloading";
  const canPause = transfer.status === "active" || transfer.status === "queued";
  const canCancel = canPause || transfer.status === "paused";

  return (
    <div className={styles.row} data-status={transfer.status}>
      <span className={styles.direction} role="img" aria-label={directionLabel}>
        <Icon
          name={transfer.direction === "upload" ? "upload" : "download"}
          size={16}
        />
      </span>
      <span className={styles.name} title={transfer.name}>
        {transfer.name}
      </span>
      <span className={styles.muted} title={transfer.destination}>
        to {transfer.destination}
      </span>
      <div
        className={styles.track}
        role="progressbar"
        aria-label={`${directionLabel} ${transfer.name}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <div className={styles.fill} style={{ width: `${String(percent)}%` }} />
      </div>
      <span className={styles.figure}>
        {formatProgress(transfer.bytesDone, transfer.bytesTotal)}
      </span>
      <span
        className={styles.figure}
        title={transfer.status === "failed" ? statusText(transfer) : undefined}
      >
        {statusText(transfer)}
      </span>
      <span className={styles.actions}>
        {canPause ? (
          <IconButton
            icon="pause"
            label={`Pause ${transfer.name}`}
            iconSize={14}
            onClick={onPause}
          />
        ) : null}
        {transfer.status === "paused" ? (
          <IconButton
            icon="play"
            label={`Resume ${transfer.name}`}
            iconSize={14}
            onClick={onResume}
          />
        ) : null}
        {transfer.status === "failed" ? (
          <IconButton
            icon="refresh"
            label={`Retry ${transfer.name}`}
            iconSize={14}
            onClick={onRetry}
          />
        ) : null}
        {canCancel ? (
          <IconButton
            icon="close"
            label={`Cancel ${transfer.name}`}
            iconSize={12}
            onClick={onCancel}
          />
        ) : null}
      </span>
    </div>
  );
}
