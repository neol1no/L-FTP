import { Icon, type IconName } from "../../components/Icon";
import { IconButton } from "../../components/IconButton/IconButton";
import styles from "./PaneToolbar.module.css";

interface PaneToolbarProps {
  placeIcon: IconName;
  place: string;
  folder: string;
}

export function PaneToolbar({ placeIcon, place, folder }: PaneToolbarProps) {
  return (
    <div className={styles.toolbar}>
      <IconButton icon="back" label="Back" />
      <IconButton icon="up" label="Up one folder" />
      <div className={styles.path}>
        <Icon name={placeIcon} size={14} className={styles.placeIcon} />
        <span className={styles.place}>{place}</span>
        <span className={styles.separator}>›</span>
        <span className={styles.folder}>{folder}</span>
      </div>
      <IconButton icon="search" label="Search" />
      <IconButton icon="new-folder" label="New folder" />
      <IconButton icon="refresh" label="Refresh" />
    </div>
  );
}
