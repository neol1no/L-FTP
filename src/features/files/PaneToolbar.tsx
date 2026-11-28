import { Icon, type IconName } from "../../components/Icon";
import { IconButton } from "../../components/IconButton/IconButton";
import styles from "./PaneToolbar.module.css";

interface PaneToolbarProps {
  placeIcon: IconName;
  place: string;
  folder: string;
  fullPath: string | null;
  onBack: (() => void) | null;
  onUp: (() => void) | null;
  onRefresh: (() => void) | null;
  onNewFolder: (() => void) | null;
  searching: boolean;
  query: string;
  onQueryChange: (query: string) => void;
  onToggleSearch: () => void;
}

export function PaneToolbar({
  placeIcon,
  place,
  folder,
  fullPath,
  onBack,
  onUp,
  onRefresh,
  onNewFolder,
  searching,
  query,
  onQueryChange,
  onToggleSearch,
}: PaneToolbarProps) {
  return (
    <div className={styles.toolbar}>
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
        <div className={styles.path} title={fullPath ?? undefined}>
          <Icon name={placeIcon} size={14} className={styles.placeIcon} />
          <span className={styles.place}>{place}</span>
          {folder ? (
            <>
              <span className={styles.separator}>›</span>
              <span className={styles.folder}>{folder}</span>
            </>
          ) : null}
        </div>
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
