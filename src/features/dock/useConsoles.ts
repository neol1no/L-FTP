import { useCallback, useEffect, useRef, useState } from "react";
import { api, type ConsoleLine } from "../../lib/api";
import { pushHistory } from "../../lib/commandHistory";
import type { OpenSession } from "../connections/useConnections";

interface ConsoleState {
  lines: readonly ConsoleLine[];
  folder: string;
  history: readonly string[];
}

function openingLines(session: OpenSession): ConsoleLine[] {
  const { server } = session;
  const encrypted = server.encryption !== "plain";
  const lines: ConsoleLine[] = [
    {
      text: `Connected to ${server.host}:${String(server.port)}, ${
        server.encryption === "sftp"
          ? "over SFTP"
          : encrypted
            ? "encrypted with TLS"
            : "not encrypted"
      }`,
      tone: encrypted ? "success" : "warning",
    },
  ];
  if (session.welcome) {
    lines.push({ text: session.welcome, tone: "dim" });
  }
  return lines;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}

/** One console per open server: its output, its current folder and its history. */
export function useConsoles(sessions: readonly OpenSession[]) {
  const [consoles, setConsoles] = useState<Record<string, ConsoleState>>({});
  const [commandsRun, setCommandsRun] = useState(0);
  const seeded = useRef(new Set<string>());

  useEffect(() => {
    for (const session of sessions) {
      if (!seeded.current.has(session.sessionId)) {
        seeded.current.add(session.sessionId);
        setConsoles((current) => ({
          ...current,
          [session.sessionId]: {
            lines: openingLines(session).map((line) => ({
              ...line,
              at: Date.now(),
            })),
            folder: session.initial.path,
            history: [],
          },
        }));
      }
    }
  }, [sessions]);

  const change = useCallback(
    (sessionId: string, edit: (state: ConsoleState) => ConsoleState) => {
      setConsoles((current) => {
        const existing = current[sessionId];
        if (!existing) {
          return current;
        }
        const next = edit(existing);
        const now = Date.now();
        return {
          ...current,
          [sessionId]: {
            ...next,
            lines: next.lines.map((line) =>
              line.at === undefined ? { ...line, at: now } : line,
            ),
          },
        };
      });
    },
    [],
  );

  const clear = useCallback(
    (sessionId: string) => {
      change(sessionId, (state) => ({ ...state, lines: [] }));
    },
    [change],
  );

  const run = useCallback(
    async (
      sessionId: string,
      line: string,
      localFolder: string,
      prompt: string,
    ) => {
      const trimmed = line.trim();
      if (trimmed.toLowerCase() === "clear") {
        clear(sessionId);
        return;
      }
      change(sessionId, (state) => ({
        ...state,
        history: pushHistory(state.history, trimmed),
      }));
      try {
        const output = await api.runConsoleCommand(
          sessionId,
          trimmed,
          localFolder,
        );
        change(sessionId, (state) => ({
          ...state,
          folder: output.folder ?? state.folder,
          lines: [
            ...state.lines,
            { text: `${prompt} › ${output.echo}`, tone: "command" },
            ...output.lines,
          ],
        }));
      } catch (error) {
        change(sessionId, (state) => ({
          ...state,
          lines: [
            ...state.lines,
            { text: `${prompt} › ${trimmed}`, tone: "command" },
            { text: messageOf(error), tone: "warning" },
          ],
        }));
      }
      setCommandsRun((count) => count + 1);
    },
    [change, clear],
  );

  return { consoles, run, clear, commandsRun };
}
