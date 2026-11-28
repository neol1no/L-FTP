import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type PointerEvent,
} from "react";
import { api, type Place } from "../../lib/api";
import type { FileEntry } from "../../lib/fileEntry";
import { fromLocal } from "../../lib/locations";
import { joinPath } from "../../lib/remotePath";
import { FilePane, type DragStart } from "./FilePane";
import { PlacesSidebar } from "./PlacesSidebar";
import type { PaneActions } from "./useEntryActions";
import { useDirectory } from "./useDirectory";

const SIDEBAR_KEY = "lftp.placesOpen";

function readSidebarPreference(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_KEY) !== "false";
  } catch {
    return true;
  }
}

function rememberSidebarPreference(open: boolean) {
  try {
    localStorage.setItem(SIDEBAR_KEY, String(open));
  } catch {
    // A blocked store only means the choice is not remembered.
  }
}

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
  const [places, setPlaces] = useState<readonly Place[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(readSidebarPreference);

  useEffect(() => {
    void api.listPlaces().then(setPlaces);
  }, []);

  function toggleSidebar() {
    setSidebarOpen(!sidebarOpen);
    rememberSidebarPreference(!sidebarOpen);
  }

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
      sidebar={{
        open: sidebarOpen,
        onToggle: toggleSidebar,
        content: (
          <PlacesSidebar
            places={places}
            currentPath={folder ?? null}
            onOpen={directory.open}
          />
        ),
      }}
    />
  );
}
