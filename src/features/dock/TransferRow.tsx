import { Icon } from "../../components/Icon";
import { IconButton } from "../../components/IconButton/IconButton";
import { transferPercent, type TransferItem } from "../../lib/dock";
import { formatProgress, formatTimeLeft } from "../../lib/formatTransfer";
import styles from "./TransferRow.module.css";

interface TransferRowProps {
  transfer: TransferItem;
}

export function TransferRow({ transfer }: TransferRowProps) {
  const percent = transferPercent(transfer);
  const directionLabel =
    transfer.direction === "upload" ? "Uploading" : "Downloading";

  return (
    <div className={styles.row} data-status={transfer.status}>
      <span className={styles.direction} role="img" aria-label={directionLabel}>
        <Icon
          name={transfer.direction === "upload" ? "upload" : "download"}
          size={16}
        />
      </span>
      <span className={styles.name}>{transfer.name}</span>
      <span className={styles.muted}>to {transfer.destination}</span>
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
      <span className={styles.figure}>
        {transfer.secondsLeft === null
          ? ""
          : formatTimeLeft(transfer.secondsLeft)}
      </span>
      <IconButton
        icon="close"
        label={`Cancel ${transfer.name}`}
        iconSize={12}
      />
    </div>
  );
}
