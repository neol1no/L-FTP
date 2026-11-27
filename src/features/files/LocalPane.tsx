import { useCallback } from "react";
import { api } from "../../lib/api";
import type { FileEntry } from "../../lib/fileEntry";
import { fromLocal } from "../../lib/locations";
import { FilePane } from "./FilePane";
import { useDirectory } from "./useDirectory";

interface LocalPaneProps {
  refreshSignal: number;
  onUpload: (entries: readonly FileEntry[]) => void;
  onFolderChange: (path: string) => void;
}

export function LocalPane({
  refreshSignal,
  onUpload,
  onFolderChange,
}: LocalPaneProps) {
  const load = useCallback(
    (path: string | null) => api.listLocal(path).then(fromLocal),
    [],
  );
  const directory = useDirectory(load, null, null, refreshSignal);

  return (
    <FilePane
      label="Local files"
      placeIcon="computer"
      place="This computer"
      state={directory.state}
      transferVerb="Upload"
      latencyMs={null}
      onOpen={directory.open}
      onRefresh={directory.refresh}
      onBack={directory.goBack}
      onUp={directory.goUp}
      onTransfer={onUpload}
      onFolderChange={onFolderChange}
    />
  );
}
