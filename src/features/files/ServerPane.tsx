import { useCallback, useMemo, type PointerEvent } from "react";
import { api } from "../../lib/api";
import type { FileEntry } from "../../lib/fileEntry";
import { fromRemote } from "../../lib/locations";
import type { OpenSession } from "../connections/useConnections";
import { joinPath } from "../../lib/remotePath";
import { FilePane, type DragStart } from "./FilePane";
import type { PaneActions } from "./useEntryActions";
import styles from "./ServerPane.module.css";
import { useDirectory } from "./useDirectory";

interface ServerPaneProps {
  session: OpenSession;
  hidden: boolean;
  refreshSignal: number;
  onReconnect: () => void;
  onDownload: (sessionId: string, entries: readonly FileEntry[]) => void;
  onFolderChange: (sessionId: string, path: string) => void;
  dropHighlight: boolean;
  onDragStart: (event: PointerEvent, drag: DragStart) => void;
  consumeDragClick: () => boolean;
}

/** One open connection. All sessions stay mounted so switching tabs keeps each folder and selection. */
export function ServerPane({
  session,
  hidden,
  refreshSignal,
  onReconnect,
  onDownload,
  onFolderChange,
  dropHighlight,
  onDragStart,
  consumeDragClick,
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

  const folder = directory.state.location?.path;
  const actions = useMemo<PaneActions | null>(() => {
    if (folder === undefined || session.closedReason !== null) {
      return null;
    }
    return {
      createFolder: async (name) => {
        await api.remoteCreateFolder(sessionId, folder, name);
      },
      rename: async (entry, newName) => {
        await api.remoteRename(
          sessionId,
          joinPath(folder, entry.name),
          newName,
        );
      },
      remove: async (entries) => {
        await api.remoteDelete(
          sessionId,
          folder,
          entries.map((entry) => ({
            name: entry.name,
            isDirectory: entry.isDirectory,
            size: entry.size,
          })),
        );
      },
    };
  }, [folder, sessionId, session.closedReason]);

  return (
    <div className={styles.slot} data-hidden={hidden}>
      <FilePane
        paneId={sessionId}
        label="Server files"
        placeIcon="server"
        place={session.server.name}
        state={directory.state}
        transferVerb="Download"
        latencyMs={session.latencyMs}
        actions={actions}
        dropHighlight={dropHighlight}
        onDragStart={onDragStart}
        consumeDragClick={consumeDragClick}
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
