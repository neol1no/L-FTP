import { useCallback, useRef, useState } from "react";
import type { SavedServer, ServerInput } from "../../lib/api";
import type { ConnectionsApi } from "./useConnections";

export type Flow =
  | { kind: "palette" }
  | { kind: "form"; server: SavedServer | null; quick: boolean; host: string }
  | { kind: "password"; server: SavedServer }
  | { kind: "plain"; server: SavedServer }
  | { kind: "delete"; server: SavedServer };

interface FlowOptions {
  connections: ConnectionsApi;
  confirmUnencrypted: boolean;
  onConnected: (serverId: string) => void;
}

/**
 * The steps before a connection exists: picking a server, confirming plain
 * FTP, asking for a password and saving a new server. Quick connections are
 * saved only so the backend can find them, and are removed when they end.
 */
export function useConnectionFlow({
  connections,
  confirmUnencrypted,
  onConnected,
}: FlowOptions) {
  const [flow, setFlow] = useState<Flow | null>(null);
  const temporary = useRef(new Set<string>());
  const [pendingServerId, setPendingServerId] = useState<string | null>(null);
  const { connect, saveServer, deleteServer, closeSession, clearConnectError } =
    connections;

  const close = useCallback(() => {
    setFlow(null);
    clearConnectError();
  }, [clearConnectError]);

  const run = useCallback(
    async (server: SavedServer, password: string | null) => {
      clearConnectError();
      setPendingServerId(server.id);
      const connected = await connect(server, password).finally(() => {
        setPendingServerId(null);
      });
      if (connected) {
        setFlow(null);
        onConnected(server.id);
        return;
      }
      if (temporary.current.delete(server.id)) {
        void deleteServer(server);
      }
      // A password or the palette shows the problem where the user is looking.
      setFlow((current) =>
        current?.kind === "password" || current?.kind === "palette"
          ? current
          : null,
      );
    },
    [clearConnectError, connect, deleteServer, onConnected],
  );

  const proceed = useCallback(
    (server: SavedServer) => {
      if (server.hasPassword) {
        void run(server, null);
      } else {
        setFlow({ kind: "password", server });
      }
    },
    [run],
  );

  const connectTo = useCallback(
    (server: SavedServer) => {
      const open = connections.sessions.some(
        (session) =>
          session.server.id === server.id && session.closedReason === null,
      );
      if (open) {
        setFlow(null);
        onConnected(server.id);
      } else if (server.encryption === "plain" && confirmUnencrypted) {
        setFlow({ kind: "plain", server });
      } else {
        proceed(server);
      }
    },
    [confirmUnencrypted, connections.sessions, onConnected, proceed],
  );

  const disconnect = useCallback(
    (server: SavedServer) => {
      for (const session of connections.sessions) {
        if (session.server.id === server.id) {
          closeSession(session.sessionId);
        }
      }
      if (temporary.current.delete(server.id)) {
        void deleteServer(server);
      }
    },
    [closeSession, connections.sessions, deleteServer],
  );

  const submitForm = useCallback(
    async (input: ServerInput, password: string | null, quick: boolean) => {
      const saved = await saveServer(input, password);
      if (quick) {
        temporary.current.add(saved.id);
        setFlow(null);
        await run(saved, password);
      } else {
        setFlow(null);
      }
    },
    [run, saveServer],
  );

  const remove = useCallback(
    async (server: SavedServer) => {
      disconnect(server);
      await deleteServer(server);
      setFlow(null);
    },
    [deleteServer, disconnect],
  );

  return {
    flow,
    pendingServerId,
    close,
    openPalette: () => {
      clearConnectError();
      setFlow({ kind: "palette" });
    },
    openForm: (server: SavedServer | null, quick = false, host = "") => {
      setFlow({ kind: "form", server, quick, host });
    },
    askToDelete: (server: SavedServer) => {
      setFlow({ kind: "delete", server });
    },
    connectTo,
    proceed,
    run,
    disconnect,
    submitForm,
    remove,
    isTemporary: (serverId: string) => temporary.current.has(serverId),
  };
}

export type ConnectionFlowApi = ReturnType<typeof useConnectionFlow>;
