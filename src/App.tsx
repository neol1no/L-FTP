import { useCallback, useEffect, useState } from "react";
import styles from "./App.module.css";
import { MessageDialog } from "./components/MessageDialog/MessageDialog";
import { TitleBar } from "./components/TitleBar/TitleBar";
import { ConnectionDialogs } from "./features/connections/ConnectionDialogs";
import { useAutoReconnect } from "./features/connections/useAutoReconnect";
import { useConnectionFlow } from "./features/connections/useConnectionFlow";
import { useConnections } from "./features/connections/useConnections";
import { Dock, type ConsoleView, type TabRequest } from "./features/dock/Dock";
import { useConsoles } from "./features/dock/useConsoles";
import { useTransfers } from "./features/dock/useTransfers";
import { DragGhost } from "./features/files/DragGhost";
import type { DragStart } from "./features/files/FilePane";
import { LocalPane, type FolderRequest } from "./features/files/LocalPane";
import { NotConnectedPane } from "./features/files/NotConnectedPane";
import { ServerPane } from "./features/files/ServerPane";
import { useExternalDrop } from "./features/files/useExternalDrop";
import { usePaneNavigation } from "./features/files/usePaneNavigation";
import { usePointerDrag } from "./features/files/usePointerDrag";
import {
  SettingsDialog,
  type PageId,
} from "./features/settings/SettingsDialog";
import { useSettings } from "./features/settings/useSettings";
import { ToastStack } from "./features/notifications/ToastStack";
import { useTransferNotices } from "./features/notifications/useTransferNotices";
import { Sidebar } from "./features/sidebar/Sidebar";
import { LocalTerminalView } from "./features/terminal/LocalTerminalView";
import { ConflictDialog } from "./features/transfers/ConflictDialog";
import { useTransferFlow } from "./features/transfers/useTransferFlow";
import { UpdateBanner } from "./features/updates/UpdateBanner";
import { UpdateControls } from "./features/updates/UpdateControls";
import { useUpdates } from "./features/updates/useUpdates";
import { api, type Place, type TransferDirection } from "./lib/api";
import type { DropTarget } from "./lib/dropTarget";
import { SavedTransfersDialog } from "./features/transfers/SavedTransfersDialog";
import { useSavedTransfers } from "./features/transfers/useSavedTransfers";
import { ViewPreferencesContext } from "./features/files/ViewPreferences";
import type { FileEntry } from "./lib/fileEntry";
import { baseName } from "./lib/remotePath";
import type { ServerTab, WorkspaceView } from "./lib/workspace";

const LOCAL_PANE = "local";
const SIDEBAR_KEY = "lftp.sidebarOpen";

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

export function App() {
  const connections = useConnections();
  const transfers = useTransfers();
  const settings = useSettings();
  const [settingsPage, setSettingsPage] = useState<PageId | null>(null);
  const updates = useUpdates({
    loaded: settings.loaded,
    checkForUpdates: settings.settings.checkForUpdates,
    installUpdatesAutomatically: settings.settings.installUpdatesAutomatically,
  });
  const flow = useTransferFlow(settings.settings.existingFile);
  const noticeStack = useTransferNotices(
    transfers.transfers,
    settings.settings.notifyTransfers,
  );
  const consoles = useConsoles(connections.sessions);
  const navigation = usePaneNavigation();
  const [localFolder, setLocalFolder] = useState<string | null>(null);
  const [remoteFolders, setRemoteFolders] = useState<Record<string, string>>(
    {},
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [view, setView] = useState<WorkspaceView>("files");
  const [sidebarOpen, setSidebarOpen] = useState(readSidebarPreference);
  const [places, setPlaces] = useState<readonly Place[]>([]);
  const [folderRequest, setFolderRequest] = useState<FolderRequest | null>(
    null,
  );
  const [remoteRequest, setRemoteRequest] = useState<
    (FolderRequest & { sessionId: string }) | null
  >(null);
  const [tabRequest, setTabRequest] = useState<TabRequest | null>(null);
  const [selectedTabId, setSelectedTabId] = useState<string | null>(null);
  const [activePane, setActivePane] = useState(LOCAL_PANE);
  const { sessions } = connections;

  const selectTab = useCallback((serverId: string) => {
    setSelectedTabId(serverId);
    setActivePane(serverId);
    setView("files");
  }, []);
  const openBookmark = useCallback(
    (id: string) => {
      const bookmark = settings.settings.bookmarks.find(
        (item) => item.id === id,
      );
      if (!bookmark) {
        return;
      }
      if (bookmark.serverId === null) {
        setView("files");
        setActivePane(LOCAL_PANE);
        setFolderRequest((current) => ({
          path: bookmark.path,
          id: (current?.id ?? 0) + 1,
        }));
        return;
      }
      const open = connections.sessions.find(
        (session) =>
          session.server.id === bookmark.serverId &&
          session.closedReason === null,
      );
      if (!open) {
        setNotice("Connect to that server first, then open the bookmark.");
        return;
      }
      selectTab(open.server.id);
      setRemoteRequest((current) => ({
        sessionId: open.sessionId,
        path: bookmark.path,
        id: (current?.id ?? 0) + 1,
      }));
    },
    [connections.sessions, selectTab, settings.settings.bookmarks],
  );
  const savedTransfers = useSavedTransfers(connections.sessions, () => {
    setTabRequest((current) => ({
      tab: "transfers",
      id: (current?.id ?? 0) + 1,
    }));
  });
  const [comparing, setComparing] = useState(false);
  const [paneEntries, setPaneEntries] = useState<
    Readonly<Record<string, readonly FileEntry[]>>
  >({});
  const publishEntries = useCallback(
    (paneId: string, entries: readonly FileEntry[]) => {
      setPaneEntries((current) =>
        current[paneId] === entries
          ? current
          : { ...current, [paneId]: entries },
      );
    },
    [],
  );
  const connecting = useConnectionFlow({
    connections,
    confirmUnencrypted: settings.settings.confirmUnencrypted,
    onConnected: selectTab,
  });

  useAutoReconnect(settings.settings.reconnectAutomatically, connections);

  useEffect(() => {
    void api.listPlaces().then(setPlaces);
  }, []);

  const sessionOf = (serverId: string) =>
    sessions.find((session) => session.server.id === serverId);

  const tabs: ServerTab[] = connections.servers
    .filter(
      (server) =>
        !connecting.isTemporary(server.id) ||
        sessionOf(server.id) !== undefined,
    )
    .map((server) => ({
      id: server.id,
      name: server.name,
      pinned: !connecting.isTemporary(server.id),
      online: sessionOf(server.id)?.closedReason === null,
      connecting: connecting.pendingServerId === server.id,
      encryption: server.encryption,
    }));
  const activeTab = tabs.find((tab) => tab.id === selectedTabId) ?? tabs[0];
  const activeSession = activeTab ? sessionOf(activeTab.id) : undefined;
  const activeServer = connections.servers.find(
    (server) => server.id === activeTab?.id,
  );
  const activeNavigation = navigation.of(
    view === "files" ? activePane : LOCAL_PANE,
  );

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
    consoleUnavailable = "Loading…";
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

  function togglePower(serverId: string) {
    const server = connections.servers.find((item) => item.id === serverId);
    if (!server) {
      return;
    }
    selectTab(serverId);
    if (sessionOf(serverId)?.closedReason === null) {
      connecting.disconnect(server);
    } else {
      const stale = sessionOf(serverId);
      if (stale) {
        connections.closeSession(stale.sessionId);
      }
      connecting.connectTo(server);
    }
  }

  function toggleSidebar() {
    setSidebarOpen(!sidebarOpen);
    rememberSidebarPreference(!sidebarOpen);
  }

  const openPalette = connecting.openPalette;
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      if (event.key.toLowerCase() === "k") {
        event.preventDefault();
        openPalette();
      } else if (event.key === ",") {
        event.preventDefault();
        setSettingsPage("general");
      } else if (event.key.toLowerCase() === "b") {
        event.preventDefault();
        setSidebarOpen((open) => {
          rememberSidebarPreference(!open);
          return !open;
        });
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [openPalette]);

  return (
    <ViewPreferencesContext
      value={{
        showHidden: settings.settings.showHiddenFiles,
        addBookmark: (paneId, path) => {
          const serverId =
            paneId === LOCAL_PANE
              ? null
              : (sessions.find((session) => session.sessionId === paneId)
                  ?.server.id ?? null);
          const exists = settings.settings.bookmarks.some(
            (bookmark) =>
              bookmark.serverId === serverId && bookmark.path === path,
          );
          if (exists || (paneId !== LOCAL_PANE && serverId === null)) {
            return;
          }
          const name =
            path
              .split(/[/\\]/)
              .filter((part) => part !== "")
              .pop() ?? path;
          void settings.update({
            bookmarks: [
              ...settings.settings.bookmarks,
              { id: crypto.randomUUID(), name, serverId, path },
            ],
          });
        },
        comparing,
        toggleComparing: () => {
          setComparing(!comparing);
        },
        publishEntries,
        entriesAcross: (paneId) => {
          const across =
            paneId === LOCAL_PANE ? activeSession?.sessionId : LOCAL_PANE;
          return across ? (paneEntries[across] ?? null) : null;
        },
        toggleHidden: () => {
          void settings.update({
            showHiddenFiles: !settings.settings.showHiddenFiles,
          });
        },
      }}
    >
      <div className={styles.app}>
        <TitleBar
          tabs={tabs}
          activeTabId={activeTab?.id ?? null}
          view={view}
          sidebarOpen={sidebarOpen}
          encryption={
            activeSession?.closedReason === null && activeServer
              ? activeServer.encryption
              : null
          }
          onToggleSidebar={toggleSidebar}
          onBack={activeNavigation.back}
          onForward={activeNavigation.forward}
          onSelectTab={selectTab}
          onTogglePower={togglePower}
          onSelectTerminal={() => {
            setView("terminal");
          }}
          onNewConnection={openPalette}
        />
        <UpdateBanner updates={updates} />
        <div className={styles.body}>
          <Sidebar
            open={sidebarOpen}
            places={places}
            currentPath={localFolder}
            transferCount={
              transfers.transfers.filter(
                (transfer) =>
                  transfer.status === "active" || transfer.status === "queued",
              ).length
            }
            updateAvailable={updates.phase === "available"}
            bookmarks={settings.settings.bookmarks.map((bookmark) => ({
              id: bookmark.id,
              name: bookmark.name,
              place:
                bookmark.serverId === null
                  ? bookmark.path
                  : `${
                      connections.servers.find(
                        (server) => server.id === bookmark.serverId,
                      )?.name ?? "Server"
                    }: ${bookmark.path}`,
            }))}
            onOpenBookmark={openBookmark}
            onRemoveBookmark={(id) => {
              void settings.update({
                bookmarks: settings.settings.bookmarks.filter(
                  (bookmark) => bookmark.id !== id,
                ),
              });
            }}
            onOpenPlace={(path) => {
              setView("files");
              setActivePane(LOCAL_PANE);
              setFolderRequest((current) => ({
                path,
                id: (current?.id ?? 0) + 1,
              }));
            }}
            onSearch={openPalette}
            onOpenSettings={() => {
              setSettingsPage("general");
            }}
            onOpenTransfers={() => {
              setView("files");
              setTabRequest((current) => ({
                tab: "transfers",
                id: (current?.id ?? 0) + 1,
              }));
            }}
            onOpenUpdates={() => {
              setSettingsPage("updates");
            }}
          />
          <div className={styles.workspace}>
            <LocalTerminalView
              visible={view === "terminal"}
              folder={localFolder}
              fontSize={settings.settings.terminalFontSize}
            />
            {view === "terminal" ? null : (
              <>
                <main
                  className={styles.panes}
                  onPointerDownCapture={(event) => {
                    const pane = (
                      event.target as HTMLElement
                    ).closest<HTMLElement>("[data-pane-id]");
                    if (
                      pane?.dataset.paneId &&
                      pane.dataset.paneId !== "none"
                    ) {
                      setActivePane(pane.dataset.paneId);
                    }
                  }}
                >
                  <LocalPane
                    refreshSignal={refreshSignal}
                    dropHighlight={highlighted(LOCAL_PANE)}
                    confirmDelete={settings.settings.confirmDelete}
                    openRequest={folderRequest}
                    navigation={navigation}
                    onDragStart={pointerDrag.begin}
                    consumeDragClick={pointerDrag.consumeClick}
                    onUpload={(entries) => {
                      transferFromPane(
                        "upload",
                        activeSession?.sessionId,
                        entries,
                      );
                    }}
                    onFolderChange={setLocalFolder}
                  />
                  {sessions.map((session) => (
                    <ServerPane
                      key={session.sessionId}
                      session={session}
                      hidden={session.sessionId !== activeSession?.sessionId}
                      refreshSignal={refreshSignal}
                      openRequest={
                        remoteRequest?.sessionId === session.sessionId
                          ? remoteRequest
                          : null
                      }
                      dropHighlight={highlighted(session.sessionId)}
                      confirmDelete={settings.settings.confirmDelete}
                      navigation={navigation}
                      onDragStart={pointerDrag.begin}
                      consumeDragClick={pointerDrag.consumeClick}
                      onDownload={(sessionId, entries) => {
                        transferFromPane("download", sessionId, entries);
                      }}
                      onFolderChange={rememberRemoteFolder}
                      onReconnect={() => {
                        connections.closeSession(session.sessionId);
                        connecting.connectTo(session.server);
                      }}
                    />
                  ))}
                  {activeSession ? null : (
                    <NotConnectedPane
                      serverName={activeServer?.name ?? null}
                      busy={connecting.pendingServerId !== null}
                      onConnect={() => {
                        if (activeServer) {
                          connecting.connectTo(activeServer);
                        } else {
                          openPalette();
                        }
                      }}
                    />
                  )}
                </main>
                <Dock
                  transfers={transfers}
                  console={consoleView}
                  tabRequest={tabRequest}
                />
              </>
            )}
          </div>
        </div>
        <ConnectionDialogs
          connections={connections}
          flow={connecting}
          defaultEncryption={settings.settings.defaultEncryption}
        />
        {settingsPage ? (
          <SettingsDialog
            settings={settings}
            initialPage={settingsPage}
            updateControls={<UpdateControls updates={updates} />}
            servers={connections.servers}
            onImported={() => {
              void connections.reloadServers();
            }}
            onNewServer={() => {
              connecting.openForm(null);
            }}
            onEditServer={(server) => {
              connecting.openForm(server);
            }}
            onDeleteServer={connecting.askToDelete}
            onClose={() => {
              setSettingsPage(null);
            }}
          />
        ) : null}
        {pointerDrag.active ? <DragGhost drag={pointerDrag.active} /> : null}
        <ToastStack
          notices={noticeStack.notices}
          onDismiss={noticeStack.dismiss}
        />
        {flow.pending ? (
          <ConflictDialog
            conflicts={flow.pending.conflicts}
            busy={flow.busy}
            onResolve={(resolutions) => void flow.resolve(resolutions)}
            onCancel={flow.cancel}
          />
        ) : null}
        {savedTransfers.offer ? (
          <SavedTransfersDialog
            offer={savedTransfers.offer}
            onResume={savedTransfers.resume}
            onDiscard={savedTransfers.discard}
            onLater={savedTransfers.later}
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
      </div>
    </ViewPreferencesContext>
  );
}
