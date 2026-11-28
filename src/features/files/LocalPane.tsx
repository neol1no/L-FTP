import { useCallback, useMemo, type PointerEvent } from "react";
import { api } from "../../lib/api";
import type { FileEntry } from "../../lib/fileEntry";
import { fromLocal } from "../../lib/locations";
import { joinPath } from "../../lib/remotePath";
import { FilePane, type DragStart } from "./FilePane";
import type { PaneActions } from "./useEntryActions";
import { useDirectory } from "./useDirectory";

interface LocalPaneProps {
  refreshSignal: number;
  dropHighlight: boolean;
  onUpload: (entries: readonly FileEntry[]) => void;
  onFolderChange: (path: string) => void;
  onDragStart: (event: PointerEvent, drag: DragStart) => void;
  consumeDragClick: () => boolean;
}

export function LocalPane({
  refreshSignal,
  dropHighlight,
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

  const actions = useMemo<PaneActions | null>(() => {
    if (folder === undefined) {
      return null;
    }
    return {
      createFolder: async (name) => {
        await api.localCreateFolder(folder, name);
      },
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
      onOpen={directory.open}
      onRefresh={directory.refresh}
      onBack={directory.goBack}
      onUp={directory.goUp}
      onTransfer={onUpload}
      onFolderChange={onFolderChange}
      onDragStart={onDragStart}
      consumeDragClick={consumeDragClick}
    />
  );
}
