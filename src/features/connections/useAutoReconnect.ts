import { useEffect, useRef } from "react";
import type { ConnectionsApi } from "./useConnections";

const MAX_ATTEMPTS = 3;
const FIRST_DELAY_MS = 2000;

/**
 * Tries to bring back a saved connection that the server dropped. It gives up
 * after a few attempts and leaves the tab on its reconnect button.
 */
export function useAutoReconnect(
  enabled: boolean,
  connections: ConnectionsApi,
) {
  const trying = useRef(new Set<string>());
  const { sessions, connect, closeSession } = connections;
  const latest = useRef({ sessions, connect, closeSession });
  useEffect(() => {
    latest.current = { sessions, connect, closeSession };
  });

  useEffect(() => {
    if (!enabled) {
      return;
    }
    for (const dropped of sessions) {
      const { server, sessionId } = dropped;
      if (
        dropped.closedReason === null ||
        !server.hasPassword ||
        trying.current.has(server.id)
      ) {
        continue;
      }
      trying.current.add(server.id);
      const attempt = (count: number) => {
        setTimeout(() => {
          const current = latest.current;
          if (!current.sessions.some((item) => item.sessionId === sessionId)) {
            trying.current.delete(server.id);
            return;
          }
          current.closeSession(sessionId);
          void current.connect(server, null, true).then((connected) => {
            if (connected || count >= MAX_ATTEMPTS) {
              trying.current.delete(server.id);
            } else {
              attempt(count + 1);
            }
          });
        }, FIRST_DELAY_MS * count);
      };
      attempt(1);
    }
  }, [enabled, sessions]);
}
