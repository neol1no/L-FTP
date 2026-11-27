import { useCallback } from "react";
import { api } from "../../lib/api";
import { fromRemote } from "../../lib/locations";
import type { OpenSession } from "../connections/useConnections";
import { FilePane } from "./FilePane";
import styles from "./ServerPane.module.css";
import { useDirectory } from "./useDirectory";

interface ServerPaneProps {
  session: OpenSession;
  hidden: boolean;
  onReconnect: () => void;
}

/** One open connection. All sessions stay mounted so switching tabs keeps each folder and selection. */
export function ServerPane({ session, hidden, onReconnect }: ServerPaneProps) {
  const { sessionId, initial } = session;
  const load = useCallback(
    (path: string | null) => api.listRemote(sessionId, path).then(fromRemote),
    [sessionId],
  );
  const directory = useDirectory(load, initial, initial.path);

  return (
    <div className={styles.slot} data-hidden={hidden}>
      <FilePane
        label="Server files"
        placeIcon="server"
        place={session.server.name}
        state={directory.state}
        transferVerb="Download"
        latencyMs={session.latencyMs}
        onOpen={directory.open}
        onRefresh={directory.refresh}
        onBack={directory.goBack}
        onUp={directory.goUp}
        blocked={
          session.closedReason
            ? {
                title: "Connection lost",
                message: session.closedReason,
                actionLabel: "Reconnect",
                onAction: onReconnect,
              }
            : undefined
        }
      />
    </div>
  );
}
