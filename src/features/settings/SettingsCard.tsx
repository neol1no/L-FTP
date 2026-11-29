import type { ReactNode } from "react";
import styles from "./SettingsCard.module.css";

export function SettingsCard({ children }: { children: ReactNode }) {
  return <div className={styles.card}>{children}</div>;
}
