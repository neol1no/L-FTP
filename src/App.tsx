import { useCallback, useState } from "react";
import styles from "./App.module.css";
import { MessageDialog } from "./components/MessageDialog/MessageDialog";
import { TitleBar } from "./components/TitleBar/TitleBar";
import { CertificatePrompt } from "./features/connections/CertificatePrompt";
import { ConnectDialog } from "./features/connections/ConnectDialog";
import { useConnections } from "./features/connections/useConnections";
import { Dock, type ConsoleView } from "./features/dock/Dock";
import { useConsoles } from "./features/dock/useConsoles";
import { useTransfers } from "./features/dock/useTransfers";
import { DragGhost } from "./features/files/DragGhost";
import type { DragStart } from "./features/files/FilePane";
import { LocalPane } from "./features/files/LocalPane";
import { NotConnectedPane } from "./features/files/NotConnectedPane";
import { ServerPane } from "./features/files/ServerPane";
import { useExternalDrop } from "./features/files/useExternalDrop";
import { usePointerDrag } from "./features/files/usePointerDrag";
import { ConflictDialog } from "./features/transfers/ConflictDialog";
import { useTransferFlow } from "./features/transfers/useTransferFlow";
import { UpdateBanner } from "./features/updates/UpdateBanner";
import { UpdateControls } from "./features/updates/UpdateControls";
import { useUpdates } from "./features/updates/useUpdates";
import { SettingsDialog } from "./features/settings/SettingsDialog";
import { useSettings } from "./features/settings/useSettings";
import { LocalTerminalView } from "./features/terminal/LocalTerminalView";
import { api, type TransferDirection } from "./lib/api";
import type { DropTarget } from "./lib/dropTarget";
import type { FileEntry } from "./lib/fileEntry";
import { baseName } from "./lib/remotePath";
import type { ServerTab, WorkspaceView } from "./lib/workspace";

const LOCAL_PANE = "local";

export function App() {
  const connections = useConnections();
  const transfers = useTransfers();
  const settings = useSettings();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const updates = useUpdates({
    loaded: settings.loaded,
    checkForUpdates: settings.settings.checkForUpdates,
    installUpdatesAutomatically: settings.settings.installUpdatesAutomatically,
  });
  const flow = useTransferFlow();
  const consoles = useConsoles(connections.sessions);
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
  // Files arriving, or the console changing the server, mean the panes are stale.
  const refreshSignal = transfers.finishedCount + consoles.commandsRun;

  const activeConsoleId = activeSession?.sessionId;
  const activeConsole = activeConsoleId
    ? consoles.consoles[activeConsoleId]
    : undefined;
  const consolePrompt = activeConsole ? baseName(activeConsole.folder) : "ftp";
  let consoleUnavailable: string | null = null;
  if (!activeSession) {
    consoleUnavailable = "Connect to a server to use the console";
  } else if (activeSession.closedReason !== null) {
    consoleUnavailable = "This connection is closed";
  } else if (localFolder === null) {
    consoleUnavailable = "Loading�";
  }
  const consoleView: ConsoleView = {
    lines: activeConsole?.lines ?? [],
    prompt: consolePrompt,
    history: activeConsole?.history ?? [],
    unavailableReason: consoleUnavailable,
    onSubmit: (line) => {
      if (activeConsoleId && localFolder !== null) {
        void consoles.run(activeConsoleId, line, localFolder, consolePrompt);
      }
    },
    onClear: () => {
      if (activeConsoleId) {
        consoles.clear(activeConsoleId);
      }
    },
  };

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

  function requestTransfer(
    direction: TransferDirection,
    sessionId: string,
    sourceFolder: string,
    targetFolder: string,
    entries: readonly {
      name: string;
      isDirectory: boolean;
      size: number | null;
    }[],
  ) {
    void flow.begin({
      sessionId,
      direction,
      sourceFolder,
      targetFolder,
      entries: entries.map((entry) => ({
        name: entry.name,
        isDirectory: entry.isDirectory,
        size: entry.size,
      })),
    });
  }

  function remoteFolderOf(sessionId: string): string | null {
    const session = sessions.find((item) => item.sessionId === sessionId);
    return remoteFolders[sessionId] ?? session?.initial.path ?? null;
  }

  function transferFromPane(
    direction: TransferDirection,
    sessionId: string | undefined,
    entries: readonly FileEntry[],
  ) {
    const remoteFolder = sessionId ? remoteFolderOf(sessionId) : null;
    if (!sessionId || remoteFolder === null) {
      setNotice("Connect to a server before transferring files.");
      return;
    }
    if (localFolder === null) {
      return;
    }
    const upload = direction === "upload";
    requestTransfer(
      direction,
      sessionId,
      upload ? localFolder : remoteFolder,
      upload ? remoteFolder : localFolder,
      entries,
    );
  }

  function dropBetweenPanes(drag: DragStart, target: DropTarget) {
    if (drag.paneId === target.paneId) {
      return;
    }
    if (drag.paneId === LOCAL_PANE && target.paneId !== LOCAL_PANE) {
      const destination = target.folder ?? remoteFolderOf(target.paneId);
      if (destination !== null) {
        requestTransfer(
          "upload",
          target.paneId,
          drag.folder,
          destination,
          drag.entries,
        );
      }
    } else if (drag.paneId !== LOCAL_PANE && target.paneId === LOCAL_PANE) {
      const destination = target.folder ?? localFolder;
      if (destination !== null) {
        requestTransfer(
          "download",
          drag.paneId,
          drag.folder,
          destination,
          drag.entries,
        );
      }
    }
  }

  async function dropOutsideWindow(drag: DragStart) {
    if (drag.paneId === LOCAL_PANE) {
      return;
    }
    try {
      const folder = await api.folderUnderCursor();
      if (folder === null) {
        setNotice(
          "Drop on an Explorer window or the Desktop to download there.",
        );
        return;
      }
      requestTransfer(
        "download",
        drag.paneId,
        drag.folder,
        folder,
        drag.entries,
      );
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Could not find the drop folder.",
      );
    }
  }

  const pointerDrag = usePointerDrag(dropBetweenPanes, (drag) => {
    void dropOutsideWindow(drag);
  });

  async function dropFromExplorer(paths: string[], target: DropTarget) {
    if (target.paneId === LOCAL_PANE) {
      return;
    }
    const destination = target.folder ?? remoteFolderOf(target.paneId);
    if (destination === null) {
      return;
    }
    try {
      const items = await api.describeLocalPaths(paths);
      const folders = new Set(items.map((item) => item.parent));
      const [parent] = folders;
      if (parent === undefined) {
        return;
      }
      if (folders.size > 1) {
        setNotice("Drop items from one folder at a time.");
        return;
      }
      requestTransfer("upload", target.paneId, parent, destination, items);
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Could not read the dropped items.",
      );
    }
  }

  const [externalHover, setExternalHover] = useState<string | null>(null);
  useExternalDrop(
    (paths, target) => void dropFromExplorer(paths, target),
    setExternalHover,
  );

  function highlighted(paneId: string): boolean {
    const hover = pointerDrag.active?.hoverPane ?? externalHover;
    return (
      hover === paneId && (pointerDrag.active !== null || paneId !== LOCAL_PANE)
    );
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
        onOpenSettings={() => {
          setSettingsOpen(true);
        }}
      />
      <UpdateBanner updates={updates} />
      <LocalTerminalView visible={view === "terminal"} folder={localFolder} />
      {view === "terminal" ? null : (
        <>
          <main className={styles.panes}>
            <LocalPane
              refreshSignal={refreshSignal}
              dropHighlight={highlighted(LOCAL_PANE)}
              onDragStart={pointerDrag.begin}
              consumeDragClick={pointerDrag.consumeClick}
              onUpload={(entries) => {
                transferFromPane("upload", activeSession?.sessionId, entries);
              }}
              onFolderChange={setLocalFolder}
            />
            {sessions.map((session) => (
              <ServerPane
                key={session.sessionId}
                session={session}
                hidden={session.sessionId !== activeSession?.sessionId}
                refreshSignal={refreshSignal}
                dropHighlight={highlighted(session.sessionId)}
                onDragStart={pointerDrag.begin}
                consumeDragClick={pointerDrag.consumeClick}
                onDownload={(sessionId, entries) => {
                  transferFromPane("download", sessionId, entries);
                }}
                onFolderChange={rememberRemoteFolder}
                onReconnect={() => void connections.reconnect(session)}
              />
            ))}
            {sessions.length === 0 ? (
              <NotConnectedPane onConnect={connections.openDialog} />
            ) : null}
          </main>
          <Dock transfers={transfers} console={consoleView} />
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
      {settingsOpen ? (
        <SettingsDialog
          settings={settings}
          updateControls={<UpdateControls updates={updates} />}
          servers={connections.servers}
          onNewServer={connections.openDialog}
          onEditServer={connections.openDialog}
          onDeleteServer={(server) => void connections.deleteServer(server)}
          onClose={() => {
            setSettingsOpen(false);
          }}
        />
      ) : null}
      {pointerDrag.active ? <DragGhost drag={pointerDrag.active} /> : null}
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
