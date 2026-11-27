import { useCallback } from "react";
import { api } from "../../lib/api";
import { fromLocal } from "../../lib/locations";
import { FilePane } from "./FilePane";
import { useDirectory } from "./useDirectory";

export function LocalPane() {
  const load = useCallback(
    (path: string | null) => api.listLocal(path).then(fromLocal),
    [],
  );
  const directory = useDirectory(load, null, null);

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
    />
  );
}
