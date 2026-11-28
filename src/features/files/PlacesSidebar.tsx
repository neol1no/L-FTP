import { Icon, type IconName } from "../../components/Icon";
import { activePlace } from "../../lib/activePlace";
import type { Place, PlaceKind } from "../../lib/api";
import styles from "./PlacesSidebar.module.css";

interface PlacesSidebarProps {
  places: readonly Place[];
  currentPath: string | null;
  onOpen: (path: string) => void;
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

/** Shortcuts to the usual folders and the drives, like the navigation pane in Explorer. */
export function PlacesSidebar({
  places,
  currentPath,
  onOpen,
}: PlacesSidebarProps) {
  const active = activePlace(places, currentPath);
  const folders = places.filter((place) => place.kind !== "drive");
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
            onOpen(place.path);
          }}
        >
          <Icon name={ICONS[place.kind]} size={15} className={styles.icon} />
          <span className={styles.name}>{place.name}</span>
        </button>
      </li>
    );
  }

  return (
    <nav className={styles.sidebar} aria-label="Places">
      <ul className={styles.list}>{folders.map(item)}</ul>
      {drives.length > 0 ? (
        <>
          <p className={styles.heading}>Drives</p>
          <ul className={styles.list}>{drives.map(item)}</ul>
        </>
      ) : null}
    </nav>
  );
}
