import { Icon } from "../../components/Icon";
import styles from "./PaneFooter.module.css";

interface PaneFooterProps {
  summary: string;
  transferLabel: string | null;
  onTransfer: () => void;
  latencyMs: number | null;
}

export function PaneFooter({
  summary,
  transferLabel,
  onTransfer,
  latencyMs,
}: PaneFooterProps) {
  return (
    <div className={styles.footer}>
      <span>{summary}</span>
      {transferLabel ? (
        <button type="button" className={styles.transfer} onClick={onTransfer}>
          {transferLabel}
          <Icon name="arrow-right" size={14} />
        </button>
      ) : null}
      {latencyMs === null ? null : (
        <span className={styles.latency}>{latencyMs} ms</span>
      )}
    </div>
  );
}
