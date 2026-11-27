import { fileBadge } from "../../lib/fileKind";
import styles from "./FileIcon.module.css";

interface FileIconProps {
  name: string;
  isDirectory: boolean;
}

export function FileIcon({ name, isDirectory }: FileIconProps) {
  if (isDirectory) {
    return (
      <svg
        width="20"
        height="20"
        viewBox="0 0 20 20"
        aria-hidden="true"
        className={styles.folder}
      >
        <path
          d="M2 5.5A1.5 1.5 0 0 1 3.5 4H8l2 2h6.5A1.5 1.5 0 0 1 18 7.5v7a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 2 14.5z"
          fill="var(--color-accent)"
        />
      </svg>
    );
  }
  const { kind, label } = fileBadge(name);
  return (
    <span className={styles.badge} data-kind={kind} aria-hidden="true">
      {label}
    </span>
  );
}
