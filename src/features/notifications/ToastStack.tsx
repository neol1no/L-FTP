import { Icon } from "../../components/Icon";
import type { Notice } from "../../lib/transferNotices";
import styles from "./ToastStack.module.css";

interface ToastStackProps {
  notices: readonly Notice[];
  onDismiss: (id: number) => void;
}

export function ToastStack({ notices, onDismiss }: ToastStackProps) {
  if (notices.length === 0) {
    return null;
  }
  return (
    <div className={styles.stack} role="status" aria-live="polite">
      {notices.map((notice) => (
        <button
          key={notice.id}
          type="button"
          className={styles.toast}
          data-tone={notice.tone}
          onClick={() => {
            onDismiss(notice.id);
          }}
        >
          <Icon
            name={notice.tone === "success" ? "check" : "warning"}
            size={15}
          />
          <span className={styles.text}>{notice.text}</span>
        </button>
      ))}
    </div>
  );
}
