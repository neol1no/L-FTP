import { Button } from "../../components/Button/Button";
import { Icon, type IconName } from "../../components/Icon";
import styles from "./PaneMessage.module.css";

interface PaneMessageProps {
  title: string;
  message?: string;
  actionLabel?: string;
  actionIcon?: IconName;
  /** A shortcut shown beside the action. */
  actionHint?: string;
  onAction?: () => void;
  tone?: "neutral" | "problem";
}

/** Fills a pane when there are no rows to show: loading, empty, error, disconnected. */
export function PaneMessage({
  title,
  message,
  actionLabel,
  actionIcon,
  actionHint,
  onAction,
  tone = "neutral",
}: PaneMessageProps) {
  return (
    <div
      className={styles.message}
      data-tone={tone}
      role={tone === "problem" ? "alert" : "status"}
    >
      <p className={styles.title}>{title}</p>
      {message ? <p className={styles.text}>{message}</p> : null}
      {actionLabel && onAction ? (
        <span className={styles.action}>
          <Button onClick={onAction}>
            <span className={styles.actionLabel}>
              {actionIcon ? <Icon name={actionIcon} size={15} /> : null}
              {actionLabel}
            </span>
          </Button>
          {actionHint ? <kbd className={styles.hint}>{actionHint}</kbd> : null}
        </span>
      ) : null}
    </div>
  );
}
