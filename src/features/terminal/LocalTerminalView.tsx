import styles from "./LocalTerminalView.module.css";

interface LocalTerminalViewProps {
  lines: readonly string[];
  prompt: string;
}

export function LocalTerminalView({ lines, prompt }: LocalTerminalViewProps) {
  return (
    <section className={styles.terminal} aria-label="Local terminal">
      <div className={styles.header}>
        <span>
          <strong className={styles.shell}>PowerShell</strong> on this computer
        </span>
        <button type="button" className={styles.clear}>
          Clear
        </button>
      </div>
      <div className={styles.output} role="log">
        {lines.map((line, index) => (
          <div key={index} className={styles.line}>
            {line}
          </div>
        ))}
        <div className={styles.prompt}>{prompt}</div>
      </div>
    </section>
  );
}
