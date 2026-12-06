import { useCallback, useEffect, useMemo, type PointerEvent } from "react";
import { api } from "../../lib/api";
import type { FileEntry } from "../../lib/fileEntry";
import { fromRemote } from "../../lib/locations";
import type { OpenSession } from "../connections/useConnections";
import { joinPath } from "../../lib/remotePath";
import { FilePane, type DragStart } from "./FilePane";
import type { FolderRequest } from "./LocalPane";
import type { PaneActions } from "./useEntryActions";
import styles from "./ServerPane.module.css";
import { useDirectory } from "./useDirectory";
import type { PaneNavigationApi } from "./usePaneNavigation";

interface ServerPaneProps {
  session: OpenSession;
  hidden: boolean;
  refreshSignal: number;
  /** A folder a bookmark asked to open. */
  openRequest: FolderRequest | null;
  onReconnect: () => void;
  onDownload: (sessionId: string, entries: readonly FileEntry[]) => void;
  onFolderChange: (sessionId: string, path: string) => void;
  dropHighlight: boolean;
  confirmDelete: boolean;
  navigation: PaneNavigationApi;
  onDragStart: (event: PointerEvent, drag: DragStart) => void;
  consumeDragClick: () => boolean;
}

/** One open connection. All sessions stay mounted so switching tabs keeps each folder and selection. */
export function ServerPane({
  session,
  hidden,
  refreshSignal,
  openRequest,
  onReconnect,
  onDownload,
  onFolderChange,
  dropHighlight,
  confirmDelete,
  navigation,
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
  const { open } = directory;

  useEffect(() => {
    if (openRequest) {
      open(openRequest.path);
    }
    // Only a new request opens a folder, not a change in how it is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openRequest]);

  useEffect(() => {
    navigation.register(sessionId, {
      back: directory.goBack,
      forward: directory.goForward,
    });
  });
  useEffect(
    () => () => {
      navigation.forget(sessionId);
    },
    // Forgetting only matters when the pane goes away.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sessionId],
  );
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
      search: (pattern) => api.remoteSearch(sessionId, folder, pattern),
      folderSize: (entry) =>
        api.remoteFolderSize(sessionId, joinPath(folder, entry.name)),
      edit: async (entry) => {
        await api.remoteEdit(sessionId, joinPath(folder, entry.name));
      },
      changePermissions: async (entries, mode) => {
        await api.remoteChmod(
          sessionId,
          entries.map((entry) => joinPath(folder, entry.name)),
          mode,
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
        confirmDelete={confirmDelete}
        onDragStart={onDragStart}
        consumeDragClick={consumeDragClick}
        onOpen={directory.open}
        onRefresh={directory.refresh}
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
