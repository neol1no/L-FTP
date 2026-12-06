import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type SubmitEvent,
} from "react";
import { Icon } from "../../components/Icon";
import type { ConsoleLine } from "../../lib/api";
import { lineTime } from "../../lib/consoleLog";
import { isSensitiveCommand, stepHistory } from "../../lib/commandHistory";
import styles from "./ConsolePanel.module.css";

interface ConsolePanelProps {
  lines: readonly ConsoleLine[];
  prompt: string;
  history: readonly string[];
  /** Why the console cannot be used right now, or null when it can. */
  unavailableReason: string | null;
  onSubmit: (command: string) => void;
  showTimes: boolean;
}

export function ConsolePanel({
  lines,
  prompt,
  history,
  unavailableReason,
  onSubmit,
  showTimes,
}: ConsolePanelProps) {
  const [command, setCommand] = useState("");
  const [cursor, setCursor] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const log = logRef.current;
    if (log) {
      log.scrollTop = log.scrollHeight;
    }
  }, [lines]);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (command.trim() === "") {
      return;
    }
    onSubmit(command);
    setCommand("");
    setCursor(null);
    setDraft("");
  }

  function browseHistory(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") {
      return;
    }
    event.preventDefault();
    const typed = cursor === null ? command : draft;
    if (cursor === null) {
      setDraft(command);
    }
    const next = stepHistory(
      history,
      cursor,
      event.key === "ArrowUp" ? "older" : "newer",
      typed,
    );
    setCursor(next.index);
    setCommand(next.text);
  }

  return (
    <div className={styles.console}>
      <div ref={logRef} className={styles.log} role="log">
        <div className={styles.lines}>
          {lines.map((line, index) => (
            <div key={index} className={styles.line} data-tone={line.tone}>
              {showTimes ? (
                <span className={styles.time}>{lineTime(line)} </span>
              ) : null}
              {line.text}
            </div>
          ))}
        </div>
      </div>
      <form className={styles.input} onSubmit={submit}>
        <label className={styles.prompt} htmlFor="ftp-console-input">
          {prompt} ›<span className={styles.hidden}> FTP command</span>
        </label>
        <input
          id="ftp-console-input"
          type={isSensitiveCommand(command) ? "password" : "text"}
          value={command}
          disabled={unavailableReason !== null}
          onChange={(event) => {
            setCommand(event.target.value);
            setCursor(null);
          }}
          onKeyDown={browseHistory}
          placeholder={unavailableReason ?? "Type a command, or help"}
          autoComplete="off"
          spellCheck={false}
        />
        <button
          type="submit"
          className={styles.send}
          aria-label="Run command"
          disabled={unavailableReason !== null || command.trim() === ""}
        >
          <Icon name="up" size={16} />
        </button>
      </form>
    </div>
  );
}
