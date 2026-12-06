import { Icon, type IconName } from "../../components/Icon";
import { IconButton } from "../../components/IconButton/IconButton";
import { PathBar } from "./PathBar";
import styles from "./PaneToolbar.module.css";

interface PaneToolbarProps {
  placeIcon: IconName;
  place: string;
  path: string | null;
  onNavigate: ((path: string) => void) | null;
  onRefresh: (() => void) | null;
  searching: boolean;
  query: string;
  onQueryChange: (query: string) => void;
  onToggleSearch: () => void;
  showHidden: boolean;
  onToggleHidden: () => void;
  comparing: boolean;
  onToggleComparing: () => void;
}

export function PaneToolbar({
  placeIcon,
  place,
  path,
  onNavigate,
  onRefresh,
  searching,
  query,
  onQueryChange,
  onToggleSearch,
  showHidden,
  onToggleHidden,
  comparing,
  onToggleComparing,
}: PaneToolbarProps) {
  return (
    <div className={styles.toolbar}>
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
        icon="compare"
        label={comparing ? "Stop comparing" : "Compare with the other side"}
        onClick={onToggleComparing}
      />
      <IconButton
        icon={showHidden ? "eye" : "eye-off"}
        label={showHidden ? "Hide hidden files" : "Show hidden files"}
        onClick={onToggleHidden}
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
