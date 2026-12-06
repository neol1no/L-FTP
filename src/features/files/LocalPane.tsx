import { useCallback, useEffect, useMemo, type PointerEvent } from "react";
import { api } from "../../lib/api";
import type { FileEntry } from "../../lib/fileEntry";
import { fromLocal } from "../../lib/locations";
import { joinPath } from "../../lib/remotePath";
import { FilePane, type DragStart } from "./FilePane";
import type { PaneNavigationApi } from "./usePaneNavigation";
import type { PaneActions } from "./useEntryActions";
import { useDirectory } from "./useDirectory";

export interface FolderRequest {
  path: string;
  id: number;
}

interface LocalPaneProps {
  refreshSignal: number;
  dropHighlight: boolean;
  confirmDelete: boolean;
  /** A folder the places sidebar asked to open. */
  openRequest: FolderRequest | null;
  navigation: PaneNavigationApi;
  onUpload: (entries: readonly FileEntry[]) => void;
  onFolderChange: (path: string) => void;
  onDragStart: (event: PointerEvent, drag: DragStart) => void;
  consumeDragClick: () => boolean;
}

export function LocalPane({
  refreshSignal,
  dropHighlight,
  confirmDelete,
  openRequest,
  navigation,
  onUpload,
  onFolderChange,
  onDragStart,
  consumeDragClick,
}: LocalPaneProps) {
  const load = useCallback(
    (path: string | null) => api.listLocal(path).then(fromLocal),
    [],
  );
  const directory = useDirectory(load, null, null, refreshSignal);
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
    navigation.register("local", {
      back: directory.goBack,
      forward: directory.goForward,
    });
  });

  const actions = useMemo<PaneActions | null>(() => {
    if (folder === undefined) {
      return null;
    }
    return {
      createFolder: async (name) => {
        await api.localCreateFolder(folder, name);
      },
      search: (pattern) => api.localSearch(folder, pattern),
      folderSize: (entry) => api.localFolderSize(joinPath(folder, entry.name)),
      rename: async (entry, newName) => {
        await api.localRename(joinPath(folder, entry.name), newName);
      },
      remove: async (entries) => {
        await api.localDelete(
          folder,
          entries.map((entry) => entry.name),
        );
      },
    };
  }, [folder]);

  return (
    <FilePane
      paneId="local"
      label="Local files"
      placeIcon="computer"
      place="This computer"
      state={directory.state}
      transferVerb="Upload"
      latencyMs={null}
      actions={actions}
      dropHighlight={dropHighlight}
      confirmDelete={confirmDelete}
      onOpen={directory.open}
      onRefresh={directory.refresh}
      onUp={directory.goUp}
      onTransfer={onUpload}
      onFolderChange={onFolderChange}
      onDragStart={onDragStart}
      consumeDragClick={consumeDragClick}
    />
  );
}
