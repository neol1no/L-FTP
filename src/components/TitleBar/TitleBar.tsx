import type { PointerEvent } from "react";
import { windowControls } from "../../lib/windowControls";
import type { Encryption, ServerTab, WorkspaceView } from "../../lib/workspace";
import { AppMark } from "../AppMark";
import { Icon } from "../Icon";
import { IconButton } from "../IconButton/IconButton";
import { EncryptionBadge } from "./EncryptionBadge";
import styles from "./TitleBar.module.css";
import { TitleBarTab } from "./TitleBarTab";

interface TitleBarProps {
  tabs: readonly ServerTab[];
  activeTabId: string | null;
  view: WorkspaceView;
  sidebarOpen: boolean;
  /** Set while the active server is connected. */
  encryption: Encryption | null;
  onToggleSidebar: () => void;
  onBack: (() => void) | null;
  onForward: (() => void) | null;
  onSelectTab: (id: string) => void;
  onTogglePower: (id: string) => void;
  onSelectTerminal: () => void;
  onNewConnection: () => void;
}

function startDragOnEmptyArea(event: PointerEvent<HTMLElement>) {
  const target = event.target as HTMLElement;
  if (event.button === 0 && !target.closest("button")) {
    void windowControls.startDrag();
  }
}

export function TitleBar({
  tabs,
  activeTabId,
  view,
  sidebarOpen,
  encryption,
  onToggleSidebar,
  onBack,
  onForward,
  onSelectTab,
  onTogglePower,
  onSelectTerminal,
  onNewConnection,
}: TitleBarProps) {
  return (
    <header
      className={styles.bar}
      onPointerDown={startDragOnEmptyArea}
      onDoubleClick={(event) => {
        if (!(event.target as HTMLElement).closest("button")) {
          void windowControls.toggleMaximize();
        }
      }}
    >
      <IconButton
        icon="sidebar"
        label={sidebarOpen ? "Hide sidebar" : "Show sidebar"}
        onClick={onToggleSidebar}
      />
      <span className={styles.brand}>
        <AppMark />
        <span className={styles.name}>L-FTP</span>
      </span>
      <IconButton
        icon="back"
        label="Back"
        disabled={onBack === null}
        onClick={onBack ?? undefined}
      />
      <IconButton
        icon="forward"
        label="Forward"
        disabled={onForward === null}
        onClick={onForward ?? undefined}
      />
      <div className={styles.tabs}>
        {tabs.map((tab) => (
          <TitleBarTab
            key={tab.id}
            label={tab.name}
            active={view === "files" && tab.id === activeTabId}
            onSelect={() => {
              onSelectTab(tab.id);
            }}
            leading={
              tab.pinned ? (
                <Icon name="pin" size={14} />
              ) : (
                <Icon name="server" size={14} />
              )
            }
            trailing={
              <button
                type="button"
                className={styles.power}
                data-online={tab.online}
                data-busy={tab.connecting}
                aria-label={
                  tab.online ? `Disconnect ${tab.name}` : `Connect ${tab.name}`
                }
                title={tab.online ? "Disconnect" : "Connect"}
                onClick={() => {
                  onTogglePower(tab.id);
                }}
              >
                <Icon name="power" size={14} />
              </button>
            }
          />
        ))}
        {tabs.length > 0 ? (
          <span className={styles.divider} aria-hidden="true" />
        ) : null}
        <TitleBarTab
          label="Local terminal"
          active={view === "terminal"}
          onSelect={onSelectTerminal}
          leading={<Icon name="terminal" size={14} />}
        />
        <IconButton
          icon="plus"
          label="Connect to a server"
          onClick={onNewConnection}
        />
      </div>
      {encryption ? <EncryptionBadge encryption={encryption} /> : null}
      <IconButton
        icon="minimize"
        label="Minimize"
        onClick={() => void windowControls.minimize()}
      />
      <IconButton
        icon="maximize"
        label="Maximize"
        onClick={() => void windowControls.toggleMaximize()}
      />
      <IconButton
        icon="close"
        label="Close"
        onClick={() => void windowControls.close()}
      />
    </header>
  );
}
