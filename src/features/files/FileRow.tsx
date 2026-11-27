import type { KeyboardEvent, MouseEvent } from "react";
import type { FileEntry } from "../../lib/fileEntry";
import { formatBytes } from "../../lib/formatBytes";
import { formatModified } from "../../lib/formatModified";
import { FileIcon } from "./FileIcon";
import styles from "./FileRow.module.css";

interface FileRowProps {
  entry: FileEntry;
  selected: boolean;
  now: Date;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
  onOpen: () => void;
}

export function FileRow({
  entry,
  selected,
  now,
  onClick,
  onOpen,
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
      className={styles.row}
      onClick={onClick}
      onDoubleClick={entry.isDirectory ? onOpen : undefined}
      onKeyDown={openFolderOnEnter}
    >
      <span className={styles.name}>
        <FileIcon name={entry.name} isDirectory={entry.isDirectory} />
        <span className={styles.label}>{entry.name}</span>
      </span>
      <span className={styles.meta}>
        {entry.size === null ? "" : formatBytes(entry.size)}
      </span>
      <span className={styles.meta}>{formatModified(entry.modified, now)}</span>
    </button>
  );
}
