import { Icon, type IconName } from "../../components/Icon";
import { activePlace } from "../../lib/activePlace";
import type { Place, PlaceKind } from "../../lib/api";
import { formatBytes } from "../../lib/formatBytes";
import styles from "./Sidebar.module.css";

export interface BookmarkItem {
  id: string;
  name: string;
  /** Where it points, such as the server name or "This computer". */
  place: string;
}

interface SidebarProps {
  open: boolean;
  places: readonly Place[];
  currentPath: string | null;
  transferCount: number;
  updateAvailable: boolean;
  bookmarks: readonly BookmarkItem[];
  onOpenBookmark: (id: string) => void;
  onRemoveBookmark: (id: string) => void;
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
  bookmarks,
  onOpenBookmark,
  onRemoveBookmark,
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
          {bookmarks.length > 0 ? (
            <>
              <p className={styles.heading}>Bookmarks</p>
              <ul className={styles.list}>
                {bookmarks.map((bookmark) => (
                  <li key={bookmark.id} className={styles.bookmark}>
                    <button
                      type="button"
                      className={styles.item}
                      title={bookmark.place}
                      onClick={() => {
                        onOpenBookmark(bookmark.id);
                      }}
                    >
                      <Icon name="pin" size={16} className={styles.icon} />
                      <span className={styles.name}>{bookmark.name}</span>
                    </button>
                    <button
                      type="button"
                      className={styles.remove}
                      aria-label={`Remove bookmark ${bookmark.name}`}
                      onClick={() => {
                        onRemoveBookmark(bookmark.id);
                      }}
                    >
                      <Icon name="close" size={12} />
                    </button>
                  </li>
                ))}
              </ul>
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
