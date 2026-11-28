import type { PointerEvent } from "react";
import { windowControls } from "../../lib/windowControls";
import type { ServerTab, WorkspaceView } from "../../lib/workspace";
import { AppMark } from "../AppMark";
import { Icon } from "../Icon";
import { IconButton } from "../IconButton/IconButton";
import { EncryptionBadge } from "./EncryptionBadge";
import styles from "./TitleBar.module.css";
import { TitleBarTab } from "./TitleBarTab";

interface TitleBarProps {
  servers: readonly ServerTab[];
  activeServer: ServerTab | undefined;
  view: WorkspaceView;
  onSelectServer: (serverId: string) => void;
  onCloseServer: (serverId: string) => void;
  onSelectTerminal: () => void;
  onNewConnection?: () => void;
  onOpenSettings: () => void;
}

function startDragOnEmptyArea(event: PointerEvent<HTMLElement>) {
  const target = event.target as HTMLElement;
  if (event.button === 0 && !target.closest("button")) {
    void windowControls.startDrag();
  }
}

export function TitleBar({
  servers,
  activeServer,
  view,
  onSelectServer,
  onCloseServer,
  onSelectTerminal,
  onNewConnection,
  onOpenSettings,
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
      <span className={styles.mark}>
        <AppMark />
      </span>
      {servers.map((server) => (
        <TitleBarTab
          key={server.id}
          label={server.name}
          active={view === "files" && server.id === activeServer?.id}
          onSelect={() => {
            onSelectServer(server.id);
          }}
          onClose={() => {
            onCloseServer(server.id);
          }}
          leading={<span className={styles.dot} data-online={server.online} />}
        />
      ))}
      <span className={styles.divider} aria-hidden="true" />
      <TitleBarTab
        label="Local terminal"
        active={view === "terminal"}
        onSelect={onSelectTerminal}
        leading={<Icon name="terminal" size={14} />}
      />
      <IconButton
        icon="plus"
        label="New connection"
        onClick={onNewConnection}
      />
      <div className={styles.spacer} />
      {activeServer ? (
        <EncryptionBadge encryption={activeServer.encryption} />
      ) : null}
      <IconButton icon="settings" label="Settings" onClick={onOpenSettings} />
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
