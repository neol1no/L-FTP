import { useState, type SubmitEvent } from "react";
import type { ConsoleLine } from "../../lib/dock";
import styles from "./ConsolePanel.module.css";

interface ConsolePanelProps {
  lines: readonly ConsoleLine[];
  prompt: string;
  onSubmit: (command: string) => void;
}

export function ConsolePanel({ lines, prompt, onSubmit }: ConsolePanelProps) {
  const [command, setCommand] = useState("");

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = command.trim();
    if (trimmed === "") {
      return;
    }
    onSubmit(trimmed);
    setCommand("");
  }

  return (
    <div className={styles.console}>
      <div className={styles.log} role="log">
        {lines.map((line, index) => (
          <div key={index} className={styles.line} data-tone={line.tone}>
            {line.text}
          </div>
        ))}
      </div>
      <form className={styles.input} onSubmit={submit}>
        <label className={styles.prompt} htmlFor="ftp-console-input">
          {prompt} ›<span className={styles.hidden}> FTP command</span>
        </label>
        <input
          id="ftp-console-input"
          value={command}
          onChange={(event) => {
            setCommand(event.target.value);
          }}
          placeholder="Type a command, or help"
          autoComplete="off"
          spellCheck={false}
        />
      </form>
    </div>
  );
}
