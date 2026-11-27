import { useState } from "react";
import styles from "./App.module.css";
import { TitleBar } from "./components/TitleBar/TitleBar";
import { CertificatePrompt } from "./features/connections/CertificatePrompt";
import { ConnectDialog } from "./features/connections/ConnectDialog";
import { useConnections } from "./features/connections/useConnections";
import { Dock } from "./features/dock/Dock";
import { useTransfers } from "./features/dock/useTransfers";
import { LocalPane } from "./features/files/LocalPane";
import { NotConnectedPane } from "./features/files/NotConnectedPane";
import { ServerPane } from "./features/files/ServerPane";
import { LocalTerminalView } from "./features/terminal/LocalTerminalView";
import type { ServerTab, WorkspaceView } from "./lib/workspace";
import {
  PLACEHOLDER_SHELL_LINES,
  PLACEHOLDER_SHELL_PROMPT,
} from "./mock/shell";

export function App() {
  const connections = useConnections();
  const transfers = useTransfers();
  const [view, setView] = useState<WorkspaceView>("files");
  const { sessions, activeSession } = connections;

  const tabs: ServerTab[] = sessions.map((session) => ({
    id: session.sessionId,
    name: session.server.name,
    online: session.closedReason === null,
    encryption: session.server.encryption,
  }));
  const activeTab = tabs.find((tab) => tab.id === activeSession?.sessionId);

  return (
    <div className={styles.app}>
      <TitleBar
        servers={tabs}
        activeServer={activeTab}
        view={view}
        onSelectServer={(sessionId) => {
          connections.selectSession(sessionId);
          setView("files");
        }}
        onCloseServer={connections.closeSession}
        onSelectTerminal={() => {
          setView("terminal");
        }}
        onNewConnection={connections.openDialog}
      />
      {view === "terminal" ? (
        <LocalTerminalView
          lines={PLACEHOLDER_SHELL_LINES}
          prompt={PLACEHOLDER_SHELL_PROMPT}
        />
      ) : (
        <>
          <main className={styles.panes}>
            <LocalPane />
            {sessions.map((session) => (
              <ServerPane
                key={session.sessionId}
                session={session}
                hidden={session.sessionId !== activeSession?.sessionId}
                onReconnect={() => void connections.reconnect(session)}
              />
            ))}
            {sessions.length === 0 ? (
              <NotConnectedPane onConnect={connections.openDialog} />
            ) : null}
          </main>
          <Dock
            transfers={transfers}
            initialLines={[]}
            prompt={activeSession?.server.name ?? "ftp"}
          />
        </>
      )}
      {connections.dialogOpen ? (
        <ConnectDialog
          servers={connections.servers}
          connecting={connections.connecting}
          connectError={connections.connectError ?? connections.loadError}
          onConnect={(server, password) =>
            void connections.connect(server, password)
          }
          onSave={connections.saveServer}
          onDelete={connections.deleteServer}
          onClose={connections.closeDialog}
        />
      ) : null}
      {connections.certificateRequest ? (
        <CertificatePrompt
          certificate={connections.certificateRequest.certificate}
          busy={connections.connecting}
          onTrust={() => void connections.trustCertificate()}
          onCancel={connections.cancelCertificate}
        />
      ) : null}
    </div>
  );
}
