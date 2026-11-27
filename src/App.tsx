import { useState } from "react";
import styles from "./App.module.css";
import { TitleBar } from "./components/TitleBar/TitleBar";
import { Dock } from "./features/dock/Dock";
import { FilePane } from "./features/files/FilePane";
import { LocalTerminalView } from "./features/terminal/LocalTerminalView";
import type { WorkspaceView } from "./lib/workspace";
import {
  MOCK_CONSOLE_LINES,
  MOCK_LOCAL_ENTRIES,
  MOCK_NOW,
  MOCK_REMOTE_ENTRIES,
  MOCK_SERVERS,
  MOCK_SHELL_LINES,
  MOCK_TRANSFERS,
} from "./mock/workspace";

export function App() {
  const [servers, setServers] = useState(MOCK_SERVERS);
  const [activeServerId, setActiveServerId] = useState(MOCK_SERVERS[0]?.id);
  const [view, setView] = useState<WorkspaceView>("files");

  const activeServer = servers.find((server) => server.id === activeServerId);

  function closeServer(serverId: string) {
    const remaining = servers.filter((server) => server.id !== serverId);
    setServers(remaining);
    if (serverId === activeServerId) {
      setActiveServerId(remaining[0]?.id);
    }
  }

  return (
    <div className={styles.app}>
      <TitleBar
        servers={servers}
        activeServer={activeServer}
        view={view}
        onSelectServer={(serverId) => {
          setActiveServerId(serverId);
          setView("files");
        }}
        onCloseServer={closeServer}
        onSelectTerminal={() => {
          setView("terminal");
        }}
      />
      {view === "terminal" ? (
        <LocalTerminalView
          lines={MOCK_SHELL_LINES}
          prompt="PS C:\Projects\portfolio>"
        />
      ) : (
        <>
          <main className={styles.panes}>
            <FilePane
              label="Local files"
              placeIcon="computer"
              place="This computer"
              folder="portfolio"
              entries={MOCK_LOCAL_ENTRIES}
              transferVerb="Upload"
              latencyMs={null}
              now={MOCK_NOW}
            />
            <FilePane
              label="Server files"
              placeIcon="server"
              place={activeServer?.name ?? "No server"}
              folder="public_html"
              entries={MOCK_REMOTE_ENTRIES}
              transferVerb="Download"
              latencyMs={28}
              now={MOCK_NOW}
            />
          </main>
          <Dock
            transfers={MOCK_TRANSFERS}
            initialLines={MOCK_CONSOLE_LINES}
            prompt="public_html"
            bytesPerSecond={1.2 * 1024 * 1024}
          />
        </>
      )}
    </div>
  );
}
