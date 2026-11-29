import { INITIAL_DIRECTORY_STATE } from "../../lib/directoryState";
import { FilePane } from "./FilePane";

interface NotConnectedPaneProps {
  /** The saved server this tab stands for, or null before any is chosen. */
  serverName: string | null;
  busy: boolean;
  onConnect: () => void;
}

const IDLE_STATE = { ...INITIAL_DIRECTORY_STATE, status: "ready" } as const;

export function NotConnectedPane({
  serverName,
  busy,
  onConnect,
}: NotConnectedPaneProps) {
  return (
    <FilePane
      paneId="none"
      label="Server files"
      placeIcon="server"
      place={serverName ?? "No server"}
      state={IDLE_STATE}
      transferVerb="Download"
      latencyMs={null}
      onOpen={() => undefined}
      onRefresh={() => undefined}
      onUp={null}
      actions={null}
      dropHighlight={false}
      confirmDelete={false}
      onDragStart={() => undefined}
      consumeDragClick={() => false}
      onTransfer={() => undefined}
      onFolderChange={() => undefined}
      blocked={{
        tone: "neutral",
        title: "Not connected",
        message: serverName
          ? `Connect to ${serverName} to browse its files.`
          : "Connect to a server to browse its files.",
        actionLabel: busy
          ? "Connecting…"
          : serverName
            ? `Connect to ${serverName}`
            : "Connect to a server",
        actionIcon: "plug",
        actionHint: serverName ? undefined : "Ctrl K",
        onAction: busy ? undefined : onConnect,
      }}
    />
  );
}
