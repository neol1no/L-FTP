import { listen } from "@tauri-apps/api/event";
import { useCallback, useEffect, useState } from "react";
import {
  api,
  CommandError,
  type CertificateInfo,
  type SavedServer,
  type ServerInput,
} from "../../lib/api";
import type { DirectoryLocation } from "../../lib/directoryState";
import { fromRemote } from "../../lib/locations";

export interface OpenSession {
  sessionId: string;
  server: SavedServer;
  initial: DirectoryLocation;
  latencyMs: number | null;
  welcome: string | null;
  /** Set when the connection dropped. The tab stays so the user can reconnect. */
  closedReason: string | null;
}

export interface CertificateRequest {
  server: SavedServer;
  password: string | null;
  certificate: CertificateInfo;
}

interface LatencyEvent {
  sessionId: string;
  latencyMs: number;
}

interface SessionClosedEvent {
  sessionId: string;
  message: string;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}

export function useConnections() {
  const [servers, setServers] = useState<readonly SavedServer[]>([]);
  const [sessions, setSessions] = useState<readonly OpenSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [certificateRequest, setCertificateRequest] =
    useState<CertificateRequest | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    api.listServers().then(setServers, (error: unknown) => {
      setLoadError(messageOf(error));
    });
  }, []);

  useEffect(() => {
    const unlisteners = [
      listen<LatencyEvent>("session-latency", ({ payload }) => {
        setSessions((current) =>
          current.map((session) =>
            session.sessionId === payload.sessionId
              ? { ...session, latencyMs: payload.latencyMs }
              : session,
          ),
        );
      }),
      listen<SessionClosedEvent>("session-closed", ({ payload }) => {
        setSessions((current) =>
          current.map((session) =>
            session.sessionId === payload.sessionId
              ? { ...session, closedReason: payload.message }
              : session,
          ),
        );
      }),
    ];
    return () => {
      for (const unlisten of unlisteners) {
        void unlisten.then((stop) => {
          stop();
        });
      }
    };
  }, []);

  const reloadServers = useCallback(async () => {
    setServers(await api.listServers());
  }, []);

  const connect = useCallback(
    async (server: SavedServer, password: string | null, silent = false) => {
      setConnecting(true);
      setConnectError(null);
      try {
        const connected = await api.connect(server.id, password);
        setSessions((current) => [
          ...current,
          {
            sessionId: connected.sessionId,
            server,
            initial: fromRemote(connected.directory),
            latencyMs: connected.latencyMs,
            welcome: connected.welcome,
            closedReason: null,
          },
        ]);
        setActiveSessionId(connected.sessionId);
        return true;
      } catch (error) {
        if (
          error instanceof CommandError &&
          error.code === "untrusted_certificate" &&
          error.certificate
        ) {
          setCertificateRequest({
            server,
            password,
            certificate: error.certificate,
          });
        } else if (!silent) {
          setConnectError(messageOf(error));
        }
        return false;
      } finally {
        setConnecting(false);
      }
    },
    [],
  );

  const trustCertificate = useCallback(async () => {
    if (!certificateRequest) {
      return;
    }
    const { server, password, certificate } = certificateRequest;
    try {
      await api.trustCertificate(certificate);
    } catch (error) {
      setCertificateRequest(null);
      setConnectError(messageOf(error));
      return;
    }
    setCertificateRequest(null);
    await connect(server, password);
  }, [certificateRequest, connect]);

  const saveServer = useCallback(
    async (input: ServerInput, password: string | null) => {
      const saved = await api.saveServer(input, password);
      setServers((current) =>
        current.some((server) => server.id === saved.id)
          ? current.map((server) => (server.id === saved.id ? saved : server))
          : [...current, saved],
      );
      return saved;
    },
    [],
  );

  const deleteServer = useCallback(async (server: SavedServer) => {
    await api.deleteServer(server.id);
    setServers((current) => current.filter((item) => item.id !== server.id));
  }, []);

  const closeSession = useCallback((sessionId: string) => {
    void api.disconnect(sessionId);
    setSessions((current) =>
      current.filter((session) => session.sessionId !== sessionId),
    );
  }, []);

  const reconnect = useCallback(
    async (session: OpenSession) => {
      closeSession(session.sessionId);
      await connect(session.server, null);
    },
    [closeSession, connect],
  );

  const activeSession =
    sessions.find((session) => session.sessionId === activeSessionId) ??
    sessions.at(-1) ??
    null;

  return {
    servers,
    reloadServers,
    loadError,
    sessions,
    activeSession,
    selectSession: setActiveSessionId,
    connecting,
    connectError,
    clearConnectError: () => {
      setConnectError(null);
    },
    connect,
    certificateRequest,
    trustCertificate,
    cancelCertificate: () => {
      setCertificateRequest(null);
    },
    saveServer,
    deleteServer,
    closeSession,
    reconnect,
  };
}
export type ConnectionsApi = ReturnType<typeof useConnections>;
