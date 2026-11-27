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
}

export function PaneToolbar({
  placeIcon,
  place,
  folder,
  fullPath,
  onBack,
  onUp,
  onRefresh,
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
      <IconButton icon="search" label="Search" disabled />
      <IconButton icon="new-folder" label="New folder" disabled />
      <IconButton
        icon="refresh"
        label="Refresh"
        disabled={onRefresh === null}
        onClick={onRefresh ?? undefined}
      />
    </div>
  );
}
