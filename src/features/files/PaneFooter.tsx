import { Icon } from "../../components/Icon";
import styles from "./PaneFooter.module.css";

interface PaneFooterProps {
  summary: string;
  /** Set while something is selected, to offer moving it to the other side. */
  transferVerb: "Upload" | "Download" | null;
  transferTitle: string;
  onTransfer: () => void;
  latencyMs: number | null;
}

export function PaneFooter({
  summary,
  transferVerb,
  transferTitle,
  onTransfer,
  latencyMs,
}: PaneFooterProps) {
  return (
    <div className={styles.footer}>
      <span>{summary}</span>
      {transferVerb ? (
        <button
          type="button"
          className={styles.transfer}
          title={transferTitle}
          onClick={onTransfer}
        >
          <Icon
            name={transferVerb === "Upload" ? "upload" : "download"}
            size={14}
          />
          {transferVerb}
        </button>
      ) : null}
      {latencyMs === null ? null : (
        <span className={styles.latency}>{latencyMs} ms</span>
      )}
    </div>
  );
}
