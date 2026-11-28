import { Icon, type IconName } from "../../components/Icon";
import { IconButton } from "../../components/IconButton/IconButton";
import { PathBar } from "./PathBar";
import styles from "./PaneToolbar.module.css";

interface PaneToolbarProps {
  placeIcon: IconName;
  place: string;
  path: string | null;
  onNavigate: ((path: string) => void) | null;
  onBack: (() => void) | null;
  onUp: (() => void) | null;
  onRefresh: (() => void) | null;
  onNewFolder: (() => void) | null;
  searching: boolean;
  query: string;
  onQueryChange: (query: string) => void;
  onToggleSearch: () => void;
  /** Null when the pane has no sidebar to show or hide. */
  sidebarOpen: boolean | null;
  onToggleSidebar: (() => void) | null;
}

export function PaneToolbar({
  placeIcon,
  place,
  path,
  onNavigate,
  onBack,
  onUp,
  onRefresh,
  onNewFolder,
  searching,
  query,
  onQueryChange,
  onToggleSearch,
  sidebarOpen,
  onToggleSidebar,
}: PaneToolbarProps) {
  return (
    <div className={styles.toolbar}>
      {onToggleSidebar ? (
        <IconButton
          icon="sidebar"
          label={sidebarOpen ? "Hide places" : "Show places"}
          onClick={onToggleSidebar}
        />
      ) : null}
      <IconButton
        icon="back"
        label="Back"
        disabled={onBack === null}
        onClick={onBack ?? undefined}
      />
      <IconButton
        icon="up"
        label="Up one folder"
        disabled={onUp === null}
        onClick={onUp ?? undefined}
      />
      {searching ? (
        <div className={styles.path}>
          <Icon name="search" size={14} className={styles.placeIcon} />
          <input
            className={styles.search}
            value={query}
            placeholder="Filter by name"
            aria-label="Filter by name"
            onChange={(event) => {
              onQueryChange(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                onToggleSearch();
              }
            }}
            autoFocus
            spellCheck={false}
          />
        </div>
      ) : (
        <PathBar
          icon={placeIcon}
          place={place}
          path={path}
          onNavigate={onNavigate}
        />
      )}
      <IconButton
        icon="search"
        label={searching ? "Close filter" : "Filter by name"}
        onClick={onToggleSearch}
      />
      <IconButton
        icon="new-folder"
        label="New folder"
        disabled={onNewFolder === null}
        onClick={onNewFolder ?? undefined}
      />
      <IconButton
        icon="refresh"
        label="Refresh"
        disabled={onRefresh === null}
        onClick={onRefresh ?? undefined}
      />
    </div>
  );
}
