import type { ReactNode } from "react";
import styles from "./SettingRow.module.css";

interface SettingRowProps {
  title: string;
  description?: string;
  children?: ReactNode;
}

export function SettingRow({ title, description, children }: SettingRowProps) {
  return (
    <div className={styles.row}>
      <div className={styles.text}>
        <div className={styles.title}>{title}</div>
        {description ? (
          <div className={styles.description}>{description}</div>
        ) : null}
      </div>
      {children}
    </div>
  );
}
