import { useCallback } from "react";
import { api } from "../../lib/api";
import type { FileEntry } from "../../lib/fileEntry";
import { fromRemote } from "../../lib/locations";
import type { OpenSession } from "../connections/useConnections";
import { FilePane } from "./FilePane";
import styles from "./ServerPane.module.css";
import { useDirectory } from "./useDirectory";

interface ServerPaneProps {
  session: OpenSession;
  hidden: boolean;
  refreshSignal: number;
  onReconnect: () => void;
  onDownload: (sessionId: string, entries: readonly FileEntry[]) => void;
  onFolderChange: (sessionId: string, path: string) => void;
}

/** One open connection. All sessions stay mounted so switching tabs keeps each folder and selection. */
export function ServerPane({
  session,
  hidden,
  refreshSignal,
  onReconnect,
  onDownload,
  onFolderChange,
}: ServerPaneProps) {
  const { sessionId, initial } = session;
  const load = useCallback(
    (path: string | null) => api.listRemote(sessionId, path).then(fromRemote),
    [sessionId],
  );
  const reportFolder = useCallback(
    (path: string) => {
      onFolderChange(sessionId, path);
    },
    [onFolderChange, sessionId],
  );
  const directory = useDirectory(load, initial, initial.path, refreshSignal);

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
        onTransfer={(entries) => {
          onDownload(sessionId, entries);
        }}
        onFolderChange={reportFolder}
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
