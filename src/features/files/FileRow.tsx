import type { KeyboardEvent, MouseEvent, PointerEvent } from "react";
import type { FileEntry } from "../../lib/fileEntry";
import { formatBytes } from "../../lib/formatBytes";
import { formatModified } from "../../lib/formatModified";
import { DIFFERENCE_LABELS, type Difference } from "../../lib/compareEntries";
import { FileIcon } from "./FileIcon";
import styles from "./FileRow.module.css";

interface FileRowProps {
  entry: FileEntry;
  selected: boolean;
  /** How this file differs from the other side, when comparing. */
  difference?: Difference;
  now: Date;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
  onOpen: () => void;
  onContextMenu: (event: MouseEvent<HTMLButtonElement>) => void;
  onPointerDown: (event: PointerEvent<HTMLButtonElement>) => void;
  /** Full path of this folder, so a drag can be dropped onto it. */
  dropFolder: string | null;
  /** One-based position and list size, because rows outside the window are not rendered. */
  position: number;
  total: number;
}

export function FileRow({
  entry,
  selected,
  difference,
  now,
  onClick,
  onOpen,
  onContextMenu,
  onPointerDown,
  dropFolder,
  position,
  total,
}: FileRowProps) {
  function openFolderOnEnter(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "Enter" && entry.isDirectory) {
      event.preventDefault();
      onOpen();
    }
  }

  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      aria-posinset={position}
      aria-setsize={total}
      className={styles.row}
      onClick={onClick}
      onDoubleClick={entry.isDirectory ? onOpen : undefined}
      onKeyDown={openFolderOnEnter}
      onContextMenu={onContextMenu}
      onPointerDown={onPointerDown}
      data-row-name={entry.name}
      data-drop-folder={dropFolder ?? undefined}
    >
      <span className={styles.name} data-drag-handle>
        <FileIcon name={entry.name} isDirectory={entry.isDirectory} />
        <span className={styles.label}>{entry.name}</span>
        {difference ? (
          <span className={styles.tag} data-difference={difference}>
            {DIFFERENCE_LABELS[difference]}
          </span>
        ) : null}
      </span>
      <span className={styles.meta}>
        {entry.size === null ? "" : formatBytes(entry.size)}
      </span>
      <span className={styles.meta}>{formatModified(entry.modified, now)}</span>
    </button>
  );
}
