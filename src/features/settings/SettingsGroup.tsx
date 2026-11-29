import type { ReactNode } from "react";
import styles from "./SettingsGroup.module.css";

interface SettingsGroupProps {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}

export function SettingsGroup({ title, action, children }: SettingsGroupProps) {
  return (
    <section className={styles.group}>
      <header className={styles.header}>
        <h3 className={styles.title}>{title}</h3>
        {action}
      </header>
      {children}
    </section>
  );
}
