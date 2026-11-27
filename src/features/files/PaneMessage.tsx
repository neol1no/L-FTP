import { Button } from "../../components/Button/Button";
import styles from "./PaneMessage.module.css";

interface PaneMessageProps {
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  tone?: "neutral" | "problem";
}

/** Fills a pane when there are no rows to show: loading, empty, error, disconnected. */
export function PaneMessage({
  title,
  message,
  actionLabel,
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
        <Button onClick={onAction}>{actionLabel}</Button>
      ) : null}
    </div>
  );
}
