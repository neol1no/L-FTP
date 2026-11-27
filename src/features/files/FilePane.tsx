import { useEffect, useMemo, useState } from "react";
import type { IconName } from "../../components/Icon";
import type { DirectoryState } from "../../lib/directoryState";
import type { FileEntry } from "../../lib/fileEntry";
import { describeTransfer, summarizePane } from "../../lib/paneSummary";
import { baseName, joinPath } from "../../lib/remotePath";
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
import { PaneMessage } from "./PaneMessage";
import { PaneToolbar } from "./PaneToolbar";

interface BlockedState {
  tone?: "neutral" | "problem";
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface FilePaneProps {
  label: string;
  placeIcon: IconName;
  place: string;
  state: DirectoryState;
  transferVerb: "Upload" | "Download";
  latencyMs: number | null;
  onOpen: (path: string) => void;
  onRefresh: () => void;
  onBack: (() => void) | null;
  onUp: (() => void) | null;
  onTransfer: (entries: readonly FileEntry[]) => void;
  onFolderChange: (path: string) => void;
  /** Replaces the rows when the pane cannot show a folder, such as when disconnected. */
  blocked?: BlockedState;
}

interface PathSelection {
  path: string | null;
  selection: Selection;
}

export function FilePane({
  label,
  placeIcon,
  place,
  state,
  transferVerb,
  latencyMs,
  onOpen,
  onRefresh,
  onBack,
  onUp,
  onTransfer,
  onFolderChange,
  blocked,
}: FilePaneProps) {
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [direction, setDirection] = useState<SortDirection>("ascending");
  const [chosen, setChosen] = useState<PathSelection>({
    path: null,
    selection: EMPTY_SELECTION,
  });

  const { location } = state;
  const folderPath = location?.path;

  useEffect(() => {
    if (folderPath !== undefined) {
      onFolderChange(folderPath);
    }
  }, [folderPath, onFolderChange]);
  const entries = useMemo(() => location?.entries ?? [], [location]);
  const sorted = useMemo(
    () => sortEntries(entries, sortKey, direction),
    [entries, sortKey, direction],
  );
  const visibleNames = useMemo(
    () => sorted.map((entry) => entry.name),
    [sorted],
  );
  const selection =
    chosen.path === location?.path ? chosen.selection : EMPTY_SELECTION;
  const selectedEntries = sorted.filter((entry) =>
    selection.selected.has(entry.name),
  );
  const now = new Date();

  function changeSort(key: SortKey) {
    if (key === sortKey) {
      setDirection(direction === "ascending" ? "descending" : "ascending");
    } else {
      setSortKey(key);
      setDirection("ascending");
    }
  }

  function summary(): string {
    const text = summarizePane(entries.length, selectedEntries);
    return location && location.skipped > 0
      ? `${text}, ${String(location.skipped)} hidden`
      : text;
  }

  function rows() {
    if (blocked) {
      return <PaneMessage tone="problem" {...blocked} />;
    }
    if (state.status === "loading" && location === null) {
      return <PaneMessage title="Loading…" />;
    }
    if (state.status === "error") {
      return (
        <PaneMessage
          tone="problem"
          title="Could not open this folder"
          message={state.error ?? undefined}
          actionLabel="Try again"
          onAction={onRefresh}
        />
      );
    }
    if (location && entries.length === 0) {
      return (
        <PaneMessage
          title="This folder is empty"
          message={
            location.skipped > 0
              ? `${String(location.skipped)} items were hidden because their names are not safe to use.`
              : undefined
          }
        />
      );
    }
    return (
      <div
        className={styles.rows}
        role="listbox"
        aria-label={`${label} files`}
        aria-multiselectable
        aria-busy={state.status === "loading"}
      >
        {sorted.map((entry) => (
          <FileRow
            key={entry.name}
            entry={entry}
            selected={selection.selected.has(entry.name)}
            now={now}
            onOpen={() => {
              if (location) {
                onOpen(joinPath(location.path, entry.name));
              }
            }}
            onClick={(event) => {
              setChosen({
                path: location?.path ?? null,
                selection: selectOnClick(selection, visibleNames, entry.name, {
                  ctrl: event.ctrlKey || event.metaKey,
                  shift: event.shiftKey,
                }),
              });
            }}
          />
        ))}
      </div>
    );
  }

  return (
    <section className={styles.pane} aria-label={label}>
      <PaneToolbar
        placeIcon={placeIcon}
        place={place}
        folder={location ? baseName(location.path) : ""}
        fullPath={location?.path ?? null}
        onBack={onBack}
        onUp={onUp}
        onRefresh={onRefresh}
      />
      <ColumnHeader
        sortKey={sortKey}
        direction={direction}
        onSort={changeSort}
      />
      {rows()}
      <PaneFooter
        summary={summary()}
        transferLabel={
          selectedEntries.length > 0
            ? describeTransfer(transferVerb, selectedEntries)
            : null
        }
        onTransfer={() => {
          onTransfer(selectedEntries);
        }}
        latencyMs={latencyMs}
      />
    </section>
  );
}
