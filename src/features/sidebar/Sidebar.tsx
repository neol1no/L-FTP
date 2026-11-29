import { Icon, type IconName } from "../../components/Icon";
import { activePlace } from "../../lib/activePlace";
import type { Place, PlaceKind } from "../../lib/api";
import { formatBytes } from "../../lib/formatBytes";
import styles from "./Sidebar.module.css";

interface SidebarProps {
  open: boolean;
  places: readonly Place[];
  currentPath: string | null;
  transferCount: number;
  updateAvailable: boolean;
  onOpenPlace: (path: string) => void;
  onSearch: () => void;
  onOpenSettings: () => void;
  onOpenTransfers: () => void;
  onOpenUpdates: () => void;
}

const ICONS: Record<PlaceKind, IconName> = {
  thispc: "computer",
  home: "home",
  desktop: "desktop",
  documents: "documents",
  downloads: "download",
  pictures: "pictures",
  music: "music",
  videos: "videos",
  drive: "drive",
};

export function Sidebar({
  open,
  places,
  currentPath,
  transferCount,
  updateAvailable,
  onOpenPlace,
  onSearch,
  onOpenSettings,
  onOpenTransfers,
  onOpenUpdates,
}: SidebarProps) {
  const active = activePlace(places, currentPath);
  const thisPc = places.find((place) => place.kind === "thispc");
  const folders = places.filter(
    (place) => place.kind !== "drive" && place.kind !== "thispc",
  );
  const drives = places.filter((place) => place.kind === "drive");

  function item(place: Place) {
    return (
      <li key={place.path}>
        <button
          type="button"
          className={styles.item}
          aria-current={place === active ? "true" : undefined}
          title={place.path}
          onClick={() => {
            onOpenPlace(place.path);
          }}
        >
          <Icon name={ICONS[place.kind]} size={17} className={styles.icon} />
          <span className={styles.name}>{place.name}</span>
          {typeof place.freeBytes === "number" ? (
            <span className={styles.free}>
              {formatBytes(place.freeBytes)} free
            </span>
          ) : null}
        </button>
      </li>
    );
  }

  return (
    <aside className={styles.sidebar} data-open={open} aria-label="Sidebar">
      <div className={styles.inner} inert={!open}>
        <button type="button" className={styles.search} onClick={onSearch}>
          <Icon name="search" size={16} />
          <span className={styles.searchLabel}>Search</span>
          <kbd className={styles.kbd}>Ctrl K</kbd>
        </button>
        <nav className={styles.places} aria-label="Places">
          <p className={styles.heading}>Places</p>
          <ul className={styles.list}>{folders.map(item)}</ul>
          {drives.length > 0 ? (
            <>
              {thisPc ? (
                <button
                  type="button"
                  className={styles.headingButton}
                  onClick={() => {
                    onOpenPlace(thisPc.path);
                  }}
                >
                  Drives
                </button>
              ) : (
                <p className={styles.heading}>Drives</p>
              )}
              <ul className={styles.list}>{drives.map(item)}</ul>
            </>
          ) : null}
        </nav>
        <div className={styles.footer}>
          <button
            type="button"
            className={styles.footerButton}
            aria-label="Settings"
            title="Settings"
            onClick={onOpenSettings}
          >
            <Icon name="settings" size={18} />
          </button>
          <button
            type="button"
            className={styles.footerButton}
            aria-label="Transfers"
            title="Transfers"
            onClick={onOpenTransfers}
          >
            <Icon name="transfers" size={18} />
            {transferCount > 0 ? (
              <span className={styles.count}>{transferCount}</span>
            ) : null}
          </button>
          <span className={styles.grow} />
          <button
            type="button"
            className={styles.footerButton}
            data-attention={updateAvailable}
            aria-label="Updates"
            title="Updates"
            onClick={onOpenUpdates}
          >
            <Icon name="up" size={18} />
          </button>
        </div>
      </div>
    </aside>
  );
}
