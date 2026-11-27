import { useCallback, useState } from "react";
import styles from "./App.module.css";
import { MessageDialog } from "./components/MessageDialog/MessageDialog";
import { TitleBar } from "./components/TitleBar/TitleBar";
import { CertificatePrompt } from "./features/connections/CertificatePrompt";
import { ConnectDialog } from "./features/connections/ConnectDialog";
import { useConnections } from "./features/connections/useConnections";
import { Dock } from "./features/dock/Dock";
import { useTransfers } from "./features/dock/useTransfers";
import { LocalPane } from "./features/files/LocalPane";
import { NotConnectedPane } from "./features/files/NotConnectedPane";
import { ServerPane } from "./features/files/ServerPane";
import { ConflictDialog } from "./features/transfers/ConflictDialog";
import { useTransferFlow } from "./features/transfers/useTransferFlow";
import { LocalTerminalView } from "./features/terminal/LocalTerminalView";
import type { TransferDirection } from "./lib/api";
import type { FileEntry } from "./lib/fileEntry";
import type { ServerTab, WorkspaceView } from "./lib/workspace";
import {
  PLACEHOLDER_SHELL_LINES,
  PLACEHOLDER_SHELL_PROMPT,
} from "./mock/shell";

export function App() {
  const connections = useConnections();
  const transfers = useTransfers();
  const flow = useTransferFlow();
  const [localFolder, setLocalFolder] = useState<string | null>(null);
  const [remoteFolders, setRemoteFolders] = useState<Record<string, string>>(
    {},
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [view, setView] = useState<WorkspaceView>("files");
  const { sessions, activeSession } = connections;

  const tabs: ServerTab[] = sessions.map((session) => ({
    id: session.sessionId,
    name: session.server.name,
    online: session.closedReason === null,
    encryption: session.server.encryption,
  }));
  const activeTab = tabs.find((tab) => tab.id === activeSession?.sessionId);

  const rememberRemoteFolder = useCallback(
    (sessionId: string, path: string) => {
      setRemoteFolders((current) =>
        current[sessionId] === path
          ? current
          : { ...current, [sessionId]: path },
      );
    },
    [],
  );

  function startTransfer(
    direction: TransferDirection,
    sessionId: string | undefined,
    entries: readonly FileEntry[],
  ) {
    const session = sessions.find((item) => item.sessionId === sessionId);
    if (!session) {
      setNotice("Connect to a server before transferring files.");
      return;
    }
    const remoteFolder =
      remoteFolders[session.sessionId] ?? session.initial.path;
    if (localFolder === null) {
      return;
    }
    const upload = direction === "upload";
    void flow.begin({
      sessionId: session.sessionId,
      direction,
      sourceFolder: upload ? localFolder : remoteFolder,
      targetFolder: upload ? remoteFolder : localFolder,
      entries: entries.map((entry) => ({
        name: entry.name,
        isDirectory: entry.isDirectory,
        size: entry.size,
      })),
    });
  }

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
            <LocalPane
              refreshSignal={transfers.finishedCount}
              onUpload={(entries) => {
                startTransfer("upload", activeSession?.sessionId, entries);
              }}
              onFolderChange={setLocalFolder}
            />
            {sessions.map((session) => (
              <ServerPane
                key={session.sessionId}
                session={session}
                hidden={session.sessionId !== activeSession?.sessionId}
                refreshSignal={transfers.finishedCount}
                onDownload={(sessionId, entries) => {
                  startTransfer("download", sessionId, entries);
                }}
                onFolderChange={rememberRemoteFolder}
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
      {flow.pending ? (
        <ConflictDialog
          conflicts={flow.pending.conflicts}
          busy={flow.busy}
          onResolve={(resolutions) => void flow.resolve(resolutions)}
          onCancel={flow.cancel}
        />
      ) : null}
      {(flow.problem ?? notice) ? (
        <MessageDialog
          title="Could not start the transfer"
          message={flow.problem ?? notice ?? ""}
          onClose={() => {
            flow.dismissProblem();
            setNotice(null);
          }}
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
