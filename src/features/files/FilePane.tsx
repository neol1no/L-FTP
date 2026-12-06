import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";
import {
  ContextMenu,
  type MenuItem,
} from "../../components/ContextMenu/ContextMenu";
import type { IconName } from "../../components/Icon";
import type { DirectoryState } from "../../lib/directoryState";
import type { FileEntry } from "../../lib/fileEntry";
import { compareEntries } from "../../lib/compareEntries";
import { filterEntries, withoutHidden } from "../../lib/filterEntries";
import { ViewPreferencesContext } from "./ViewPreferences";
import { paneKeyAction } from "../../lib/paneKeys";
import { scrollToReveal, visibleRange } from "../../lib/virtualRows";
import { describeTransfer, summarizePane } from "../../lib/paneSummary";
import { joinPath } from "../../lib/remotePath";
import {
  EMPTY_SELECTION,
  selectOnClick,
  stepFrom,
  type Selection,
} from "../../lib/selection";
import {
  sortEntries,
  type SortDirection,
  type SortKey,
} from "../../lib/sortEntries";
import { ColumnHeader } from "./ColumnHeader";
import { useMarqueeSelection } from "./useMarqueeSelection";
import styles from "./FilePane.module.css";
import { FileRow } from "./FileRow";
import { PaneFooter } from "./PaneFooter";
import { PaneMessage } from "./PaneMessage";
import { PaneToolbar } from "./PaneToolbar";
import { useEntryActions, type PaneActions } from "./useEntryActions";

interface BlockedState {
  tone?: "neutral" | "problem";
  title: string;
  message?: string;
  actionLabel?: string;
  actionIcon?: IconName;
  actionHint?: string;
  onAction?: () => void;
}

export interface DragStart {
  paneId: string;
  folder: string;
  entries: readonly FileEntry[];
}

interface FilePaneProps {
  /** Identifies this pane to drag and drop: "local", or a session id. */
  paneId: string;
  label: string;
  placeIcon: IconName;
  place: string;
  state: DirectoryState;
  transferVerb: "Upload" | "Download";
  latencyMs: number | null;
  actions: PaneActions | null;
  dropHighlight: boolean;
  onOpen: (path: string) => void;
  onRefresh: () => void;
  onUp: (() => void) | null;
  onTransfer: (entries: readonly FileEntry[]) => void;
  onFolderChange: (path: string) => void;
  onDragStart: (event: PointerEvent, drag: DragStart) => void;
  /** True once, right after a drag ended, so the release is not read as a click. */
  consumeDragClick: () => boolean;
  /** Replaces the rows when the pane cannot show a folder, such as when disconnected. */
  blocked?: BlockedState;
  confirmDelete: boolean;
}

const OVERSCAN_ROWS = 8;
const DEFAULT_ROW_HEIGHT = 34;

interface PathSelection {
  path: string | null;
  selection: Selection;
}

interface MenuState {
  x: number;
  y: number;
}

export function FilePane({
  paneId,
  label,
  placeIcon,
  place,
  state,
  transferVerb,
  latencyMs,
  actions,
  dropHighlight,
  onOpen,
  onRefresh,
  onUp,
  onTransfer,
  onFolderChange,
  onDragStart,
  consumeDragClick,
  blocked,
  confirmDelete,
}: FilePaneProps) {
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [direction, setDirection] = useState<SortDirection>("ascending");
  const [chosen, setChosen] = useState<PathSelection>({
    path: null,
    selection: EMPTY_SELECTION,
  });
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [menu, setMenu] = useState<MenuState | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const focusAfterRender = useRef<string | null>(null);
  const [viewport, setViewport] = useState({
    scrollTop: 0,
    height: 0,
    rowHeight: DEFAULT_ROW_HEIGHT,
  });

  const { location } = state;
  const folderPath = location?.path;
  const entryActions = useEntryActions(
    actions,
    onRefresh,
    confirmDelete,
    location?.path ?? "",
    onOpen,
  );

  useEffect(() => {
    if (folderPath !== undefined) {
      onFolderChange(folderPath);
    }
  }, [folderPath, onFolderChange]);

  const entries = useMemo(() => location?.entries ?? [], [location]);
  const {
    showHidden,
    toggleHidden,
    addBookmark,
    comparing,
    toggleComparing,
    publishEntries,
    entriesAcross,
  } = useContext(ViewPreferencesContext);
  useEffect(() => {
    publishEntries(paneId, entries);
  }, [publishEntries, paneId, entries]);
  const across = comparing ? entriesAcross(paneId) : null;
  const differences = useMemo(
    () => (across ? compareEntries(entries, across) : null),
    [entries, across],
  );
  const visible = useMemo(
    () =>
      filterEntries(
        showHidden ? entries : withoutHidden(entries),
        searching ? query : "",
      ),
    [entries, showHidden, searching, query],
  );
  const sorted = useMemo(
    () => sortEntries(visible, sortKey, direction),
    [visible, sortKey, direction],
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
  const hasRows = sorted.length > 0;
  const transferLabel =
    transferVerb === "Upload"
      ? "Upload to server"
      : "Download to this computer";
  const now = new Date();
  const rowWindow = visibleRange(
    viewport.scrollTop,
    viewport.height,
    viewport.rowHeight,
    sorted.length,
    OVERSCAN_ROWS,
  );

  // Only the rows near the viewport exist, so a row asked to take focus may
  // need a render first. The request stays until the row is there.
  useEffect(() => {
    const name = focusAfterRender.current;
    if (name === null) {
      return;
    }
    const row = listRef.current?.querySelector<HTMLElement>(
      `[data-row-name="${CSS.escape(name)}"]`,
    );
    if (row) {
      focusAfterRender.current = null;
      row.focus();
    }
  });

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) {
      return;
    }
    const measure = () => {
      const rowHeight =
        Number.parseFloat(
          getComputedStyle(list).getPropertyValue("--size-row"),
        ) || DEFAULT_ROW_HEIGHT;
      setViewport((current) => ({
        ...current,
        height: list.clientHeight,
        rowHeight,
      }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => {
      observer.disconnect();
    };
  }, [hasRows]);

  const marquee = useMarqueeSelection({
    listRef,
    rowHeight: viewport.rowHeight,
    names: visibleNames,
    selection,
    onSelect: select,
  });

  const closeMenu = useCallback(() => {
    setMenu(null);
  }, []);

  function select(next: Selection) {
    setChosen({ path: location?.path ?? null, selection: next });
  }

  function changeSort(key: SortKey) {
    if (key === sortKey) {
      setDirection(direction === "ascending" ? "descending" : "ascending");
    } else {
      setSortKey(key);
      setDirection("ascending");
    }
  }

  function toggleSearch() {
    setSearching(!searching);
    setQuery("");
  }

  function summary(): string {
    const text = summarizePane(visible.length, selectedEntries);
    const hidden =
      location && location.skipped > 0
        ? `, ${String(location.skipped)} hidden`
        : "";
    return searching && query.trim() !== ""
      ? `${text} of ${String(entries.length)}${hidden}`
      : `${text}${hidden}`;
  }

  function openEntry(entry: FileEntry) {
    if (location && entry.isDirectory) {
      onOpen(joinPath(location.path, entry.name));
    }
  }

  function moveCursor(step: number, extend: boolean) {
    const target = stepFrom(visibleNames, selection.anchor, step);
    if (target === null) {
      return;
    }
    select(
      selectOnClick(selection, visibleNames, target, {
        ctrl: false,
        shift: extend,
      }),
    );
    reveal(target);
  }

  function reveal(name: string) {
    focusAfterRender.current = name;
    const list = listRef.current;
    const index = visibleNames.indexOf(name);
    if (!list || index === -1) {
      return;
    }
    const top = scrollToReveal(
      index,
      list.scrollTop,
      list.clientHeight,
      viewport.rowHeight,
    );
    if (top !== null) {
      list.scrollTop = top;
    }
  }

  function jumpTo(edge: "first" | "last") {
    const target =
      edge === "first"
        ? visibleNames[0]
        : visibleNames[visibleNames.length - 1];
    if (target !== undefined) {
      select(
        selectOnClick(EMPTY_SELECTION, visibleNames, target, {
          ctrl: false,
          shift: false,
        }),
      );
      reveal(target);
    }
  }

  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    const action = paneKeyAction(event);
    if (action === null) {
      return;
    }
    event.preventDefault();
    switch (action) {
      case "delete":
        entryActions.remove(selectedEntries);
        break;
      case "rename": {
        const [only] = selectedEntries;
        if (selectedEntries.length === 1 && only) {
          entryActions.rename(only);
        }
        break;
      }
      case "refresh":
        onRefresh();
        break;
      case "up":
        onUp?.();
        break;
      case "transfer":
        if (selectedEntries.length > 0) {
          onTransfer(selectedEntries);
        }
        break;
      case "copy-path":
        copyPath();
        break;
      case "new-folder":
        entryActions.newFolder();
        break;
      case "select-all":
        select({
          selected: new Set(visibleNames),
          anchor: visibleNames[0] ?? null,
        });
        break;
      case "previous":
        moveCursor(-1, false);
        break;
      case "next":
        moveCursor(1, false);
        break;
      case "extend-previous":
        moveCursor(-1, true);
        break;
      case "extend-next":
        moveCursor(1, true);
        break;
      case "first":
      case "last":
        jumpTo(action);
        break;
    }
  }

  function copyPath() {
    if (!location) {
      return;
    }
    const [only] = selectedEntries;
    const target =
      selectedEntries.length === 1 && only
        ? joinPath(location.path, only.name)
        : location.path;
    void navigator.clipboard.writeText(target).catch(() => undefined);
  }

  function openMenu(event: MouseEvent, entry: FileEntry | null) {
    event.preventDefault();
    if (entry && !selection.selected.has(entry.name)) {
      select({ selected: new Set([entry.name]), anchor: entry.name });
    }
    setMenu({ x: event.clientX, y: event.clientY });
  }

  function menuItems(): MenuItem[] {
    const [only] = selectedEntries;
    const single = selectedEntries.length === 1 ? only : undefined;
    const hasSelection = selectedEntries.length > 0;
    return [
      {
        kind: "item",
        label: "Open",
        icon: "open",
        shortcut: "Enter",
        disabled: !single?.isDirectory,
        onSelect: () => {
          if (single) {
            openEntry(single);
          }
        },
      },
      {
        kind: "item",
        label: transferLabel,
        icon: transferVerb === "Upload" ? "upload" : "download",
        shortcut: "Ctrl U",
        disabled: !hasSelection,
        onSelect: () => {
          onTransfer(selectedEntries);
        },
      },
      {
        kind: "item",
        label: "Copy path",
        icon: "copy",
        shortcut: "Ctrl Shift C",
        disabled: !location,
        onSelect: copyPath,
      },
      ...(actions?.edit
        ? [
            {
              kind: "item" as const,
              label: "Edit",
              icon: "pencil" as const,
              disabled: !single || single.isDirectory,
              onSelect: () => {
                if (single) {
                  entryActions.edit(single);
                }
              },
            },
          ]
        : []),
      {
        kind: "item",
        label: "Folder size",
        icon: "info",
        disabled: !single?.isDirectory || !actions,
        onSelect: () => {
          if (single) {
            entryActions.measure(single);
          }
        },
      },
      {
        kind: "item",
        label: "Search subfolders…",
        icon: "search",
        disabled: !actions,
        onSelect: entryActions.search,
      },
      { kind: "separator" },
      {
        kind: "item",
        label: "Rename",
        icon: "pencil",
        shortcut: "F2",
        disabled: !single || !actions,
        onSelect: () => {
          if (single) {
            entryActions.rename(single);
          }
        },
      },
      {
        kind: "item",
        label: "Delete",
        icon: "trash",
        shortcut: "Del",
        destructive: true,
        disabled: !hasSelection || !actions,
        onSelect: () => {
          entryActions.remove(selectedEntries);
        },
      },
      ...(actions?.changePermissions
        ? [
            {
              kind: "item" as const,
              label: "Permissions…",
              icon: "lock" as const,
              disabled: !hasSelection,
              onSelect: () => {
                entryActions.permissions(selectedEntries);
              },
            },
          ]
        : []),
      {
        kind: "item",
        label: "Bookmark this folder",
        icon: "pin",
        disabled: !location,
        onSelect: () => {
          if (location) {
            addBookmark(paneId, location.path);
          }
        },
      },
      { kind: "separator" },
      {
        kind: "item",
        label: "New folder",
        icon: "new-folder",
        shortcut: "Ctrl Shift N",
        disabled: !actions,
        onSelect: entryActions.newFolder,
      },
      {
        kind: "item",
        label: "Refresh",
        icon: "refresh",
        shortcut: "F5",
        onSelect: onRefresh,
      },
    ];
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
    if (location && visible.length === 0) {
      return <PaneMessage title="No names match the filter" />;
    }
    return (
      <div
        ref={listRef}
        className={styles.rows}
        role="listbox"
        aria-label={`${label} files`}
        aria-multiselectable
        aria-busy={state.status === "loading"}
        onScroll={(event) => {
          const { scrollTop } = event.currentTarget;
          setViewport((current) => ({ ...current, scrollTop }));
        }}
        onKeyDown={handleKeys}
        onPointerDown={marquee.begin}
        onContextMenu={(event) => {
          openMenu(event, null);
        }}
      >
        {marquee.box ? (
          <div
            className={styles.marquee}
            aria-hidden="true"
            style={{ top: marquee.box.top, height: marquee.box.height }}
          />
        ) : null}
        <div
          className={styles.spacer}
          aria-hidden="true"
          style={{ height: rowWindow.start * viewport.rowHeight }}
        />
        {sorted.slice(rowWindow.start, rowWindow.end).map((entry, offset) => (
          <FileRow
            key={entry.name}
            entry={entry}
            position={rowWindow.start + offset + 1}
            total={sorted.length}
            selected={selection.selected.has(entry.name)}
            difference={differences?.get(entry.name)}
            now={now}
            dropFolder={
              entry.isDirectory && location
                ? joinPath(location.path, entry.name)
                : null
            }
            onOpen={() => {
              openEntry(entry);
            }}
            onClick={(event) => {
              if (consumeDragClick() || marquee.consumeClick()) {
                return;
              }
              select(
                selectOnClick(selection, visibleNames, entry.name, {
                  ctrl: event.ctrlKey || event.metaKey,
                  shift: event.shiftKey,
                }),
              );
            }}
            onContextMenu={(event) => {
              event.stopPropagation();
              openMenu(event, entry);
            }}
            onPointerDown={(event) => {
              const grabbedName = (event.target as HTMLElement).closest(
                "[data-drag-handle]",
              );
              if (event.button !== 0 || !location || !grabbedName) {
                return;
              }
              const dragged = selection.selected.has(entry.name)
                ? selectedEntries
                : [entry];
              onDragStart(event, {
                paneId,
                folder: location.path,
                entries: dragged,
              });
            }}
          />
        ))}
        <div
          className={styles.spacer}
          aria-hidden="true"
          style={{
            height: (sorted.length - rowWindow.end) * viewport.rowHeight,
          }}
        />
      </div>
    );
  }

  return (
    <section
      className={styles.pane}
      aria-label={label}
      data-pane-id={paneId}
      data-drop-highlight={dropHighlight}
    >
      <PaneToolbar
        placeIcon={placeIcon}
        place={place}
        path={location?.path ?? null}
        onNavigate={blocked ? null : onOpen}
        onRefresh={onRefresh}
        searching={searching}
        query={query}
        onQueryChange={setQuery}
        onToggleSearch={toggleSearch}
        showHidden={showHidden}
        onToggleHidden={toggleHidden}
        comparing={comparing}
        onToggleComparing={toggleComparing}
      />
      <div className={styles.content}>
        <div className={styles.main}>
          <ColumnHeader
            sortKey={sortKey}
            direction={direction}
            onSort={changeSort}
          />
          {rows()}
        </div>
      </div>
      <PaneFooter
        summary={summary()}
        transferVerb={selectedEntries.length > 0 ? transferVerb : null}
        transferTitle={describeTransfer(transferVerb, selectedEntries)}
        onTransfer={() => {
          onTransfer(selectedEntries);
        }}
        latencyMs={latencyMs}
      />
      {menu ? (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={menuItems()}
          onClose={closeMenu}
        />
      ) : null}
      {entryActions.element}
    </section>
  );
}
