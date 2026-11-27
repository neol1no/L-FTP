import { INITIAL_DIRECTORY_STATE } from "../../lib/directoryState";
import { FilePane } from "./FilePane";

interface NotConnectedPaneProps {
  onConnect: () => void;
}

const IDLE_STATE = { ...INITIAL_DIRECTORY_STATE, status: "ready" } as const;

export function NotConnectedPane({ onConnect }: NotConnectedPaneProps) {
  return (
    <FilePane
      label="Server files"
      placeIcon="server"
      place="No server"
      state={IDLE_STATE}
      transferVerb="Download"
      latencyMs={null}
      onOpen={() => undefined}
      onRefresh={() => undefined}
      onBack={null}
      onUp={null}
      onTransfer={() => undefined}
      onFolderChange={() => undefined}
      blocked={{
        tone: "neutral",
        title: "Not connected",
        message: "Connect to a server to browse its files.",
        actionLabel: "Connect to a server",
        onAction: onConnect,
      }}
    />
  );
}
