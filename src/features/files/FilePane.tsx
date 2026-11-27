import { useMemo, useState } from "react";
import type { IconName } from "../../components/Icon";
import type { FileEntry } from "../../lib/fileEntry";
import { describeTransfer, summarizePane } from "../../lib/paneSummary";
import {
  EMPTY_SELECTION,
  selectOnClick,
  type Selection,
} from "../../lib/selection";
import {
  sortEntries,
  type SortDirection,
  type SortKey,
} from "../../lib/sortEntries";
import { ColumnHeader } from "./ColumnHeader";
import styles from "./FilePane.module.css";
import { FileRow } from "./FileRow";
import { PaneFooter } from "./PaneFooter";
import { PaneToolbar } from "./PaneToolbar";

interface FilePaneProps {
  label: string;
  placeIcon: IconName;
  place: string;
  folder: string;
  entries: readonly FileEntry[];
  transferVerb: "Upload" | "Download";
  latencyMs: number | null;
  now: Date;
}

export function FilePane({
  label,
  placeIcon,
  place,
  folder,
  entries,
  transferVerb,
  latencyMs,
  now,
}: FilePaneProps) {
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [direction, setDirection] = useState<SortDirection>("ascending");
  const [selection, setSelection] = useState<Selection>(EMPTY_SELECTION);

  const sorted = useMemo(
    () => sortEntries(entries, sortKey, direction),
    [entries, sortKey, direction],
  );
  const visibleNames = useMemo(
    () => sorted.map((entry) => entry.name),
    [sorted],
  );
  const selectedEntries = sorted.filter((entry) =>
    selection.selected.has(entry.name),
  );

  function changeSort(key: SortKey) {
    if (key === sortKey) {
      setDirection(direction === "ascending" ? "descending" : "ascending");
    } else {
      setSortKey(key);
      setDirection("ascending");
    }
  }

  return (
    <section className={styles.pane} aria-label={label}>
      <PaneToolbar placeIcon={placeIcon} place={place} folder={folder} />
      <ColumnHeader
        sortKey={sortKey}
        direction={direction}
        onSort={changeSort}
      />
      <div
        className={styles.rows}
        role="listbox"
        aria-label={`${label} files`}
        aria-multiselectable
      >
        {sorted.map((entry) => (
          <FileRow
            key={entry.name}
            entry={entry}
            selected={selection.selected.has(entry.name)}
            now={now}
            onClick={(event) => {
              setSelection(
                selectOnClick(selection, visibleNames, entry.name, {
                  ctrl: event.ctrlKey || event.metaKey,
                  shift: event.shiftKey,
                }),
              );
            }}
          />
        ))}
      </div>
      <PaneFooter
        summary={summarizePane(entries.length, selectedEntries)}
        transferLabel={
          selectedEntries.length > 0
            ? describeTransfer(transferVerb, selectedEntries)
            : null
        }
        latencyMs={latencyMs}
      />
    </section>
  );
}
