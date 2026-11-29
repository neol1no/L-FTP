import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/Button/Button";
import { api } from "../../lib/api";
import styles from "./LocalTerminalView.module.css";

interface LocalTerminalViewProps {
  visible: boolean;
  /** The local pane's folder. The shell starts there. */
  folder: string | null;
  fontSize: number;
}

function cssColor(name: string): string {
  return getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
}

function createTerminal(fontSize: number): Terminal {
  return new Terminal({
    fontFamily: cssColor("--font-mono"),
    fontSize,
    cursorBlink: true,
    scrollback: 5000,
    theme: {
      background: cssColor("--color-terminal"),
      foreground: cssColor("--color-terminal-text"),
      cursor: cssColor("--color-accent"),
      selectionBackground: cssColor("--color-row-selected"),
    },
  });
}

/**
 * A real PowerShell in a pseudo-terminal. The view stays mounted while hidden,
 * so switching tabs never interrupts the shell.
 */
export function LocalTerminalView({
  visible,
  folder,
  fontSize,
}: LocalTerminalViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const started = useRef(false);
  const initialFontSize = useRef(fontSize);
  const [exited, setExited] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  function launch(terminal: Terminal, startFolder: string) {
    setExited(false);
    setProblem(null);
    started.current = true;
    api
      .terminalStart(startFolder, terminal.cols, terminal.rows, (bytes) => {
        terminal.write(bytes);
      })
      .catch((error: unknown) => {
        started.current = false;
        setProblem(
          error instanceof Error ? error.message : "The terminal failed.",
        );
      });
  }

  useEffect(() => {
    const terminal = terminalRef.current;
    if (terminal) {
      terminal.options.fontSize = fontSize;
      fitRef.current?.fit();
    }
  }, [fontSize]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }
    const terminal = createTerminal(initialFontSize.current);
    const fit = new FitAddon();
    terminal.loadAddon(fit);
    terminal.open(container);
    terminalRef.current = terminal;
    fitRef.current = fit;

    const typing = terminal.onData((data) => {
      void api.terminalWrite(data);
    });
    terminal.attachCustomKeyEventHandler((event) => {
      if (event.type !== "keydown") {
        return true;
      }
      const copy =
        event.ctrlKey &&
        (event.key === "c" || event.key === "C") &&
        (event.shiftKey || terminal.hasSelection());
      if (copy && terminal.hasSelection()) {
        void navigator.clipboard.writeText(terminal.getSelection());
        return false;
      }
      if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === "v") {
        void navigator.clipboard.readText().then((text) => {
          terminal.paste(text);
        });
        return false;
      }
      return true;
    });

    const observer = new ResizeObserver(() => {
      if (container.offsetParent === null) {
        return;
      }
      fit.fit();
      if (started.current) {
        void api.terminalResize(terminal.cols, terminal.rows);
      }
    });
    observer.observe(container);

    const exitListener = listen("terminal-exit", () => {
      started.current = false;
      setExited(true);
    });

    return () => {
      observer.disconnect();
      typing.dispose();
      void exitListener.then((stop) => {
        stop();
      });
      terminal.dispose();
    };
  }, []);

  useEffect(() => {
    const terminal = terminalRef.current;
    if (visible && terminal) {
      fitRef.current?.fit();
      terminal.focus();
      if (!started.current && !exited && folder !== null) {
        launch(terminal, folder);
      }
    }
  }, [visible, folder, exited]);

  function restart() {
    const terminal = terminalRef.current;
    if (terminal && folder !== null) {
      terminal.clear();
      launch(terminal, folder);
    }
  }

  return (
    <section
      className={styles.terminal}
      aria-label="Local terminal"
      hidden={!visible}
    >
      <div className={styles.header}>
        <span>
          <strong className={styles.shell}>PowerShell</strong> on this computer
          {exited ? " · process ended" : ""}
        </span>
        <span className={styles.actions}>
          {exited ? <Button onClick={restart}>Restart</Button> : null}
          <Button
            onClick={() => {
              terminalRef.current?.clear();
            }}
          >
            Clear
          </Button>
        </span>
      </div>
      {problem ? (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      ) : null}
      <div ref={containerRef} className={styles.screen} />
    </section>
  );
}
