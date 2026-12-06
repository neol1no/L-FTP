import { useState } from "react";
import { ConfirmDialog } from "../../components/ConfirmDialog/ConfirmDialog";
import { MessageDialog } from "../../components/MessageDialog/MessageDialog";
import { PromptDialog } from "../../components/PromptDialog/PromptDialog";
import type { FileEntry } from "../../lib/fileEntry";
import { formatBytes } from "../../lib/formatBytes";
import type { FolderSize, SearchResult } from "../../lib/api";
import { PermissionsDialog } from "./PermissionsDialog";
import { SearchDialog } from "./SearchDialog";

/** What a pane can do to its own folder. Each pane supplies the real work. */
export interface PaneActions {
  createFolder: (name: string) => Promise<void>;
  rename: (entry: FileEntry, newName: string) => Promise<void>;
  remove: (entries: readonly FileEntry[]) => Promise<void>;
  /** Looks for names below the folder the pane shows. */
  search: (pattern: string) => Promise<SearchResult>;
  folderSize: (entry: FileEntry) => Promise<FolderSize>;
  /** Opens a server file in the system editor and uploads it after each save. */
  edit?: (entry: FileEntry) => Promise<void>;
  /** Only servers can do this, and only some of them. */
  changePermissions?: (
    entries: readonly FileEntry[],
    mode: number,
  ) => Promise<void>;
}

type ActiveDialog =
  | { kind: "new-folder" }
  | { kind: "rename"; entry: FileEntry }
  | { kind: "delete"; entries: readonly FileEntry[] }
  | { kind: "permissions"; entries: readonly FileEntry[] }
  | { kind: "search" }
  | { kind: "size"; entry: FileEntry; size: FolderSize };

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}

function deleteTitle(entries: readonly FileEntry[]): string {
  const [only] = entries;
  return entries.length === 1 && only
    ? `Delete "${only.name}"?`
    : `Delete ${String(entries.length)} items?`;
}

/**
 * Runs new folder, rename and delete with their dialogs. `element` is the
 * dialog to render, or null when none is open.
 */
export function useEntryActions(
  actions: PaneActions | null,
  afterChange: () => void,
  confirmDelete: boolean,
  folder: string,
  openFolder: (path: string) => void,
) {
  const [dialog, setDialog] = useState<ActiveDialog | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  function open(next: ActiveDialog) {
    if (actions) {
      setError(null);
      setDialog(next);
    }
  }

  async function run(task: (available: PaneActions) => Promise<void>) {
    if (!actions) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await task(actions);
      setDialog(null);
      afterChange();
    } catch (failure) {
      setError(messageOf(failure));
      // The folder may have changed even though this step failed.
      afterChange();
      if (dialog === null) {
        setProblem(messageOf(failure));
      }
    } finally {
      setBusy(false);
    }
  }

  const close = () => {
    setDialog(null);
    setError(null);
  };

  let element = null;
  if (dialog?.kind === "new-folder") {
    element = (
      <PromptDialog
        title="New folder"
        label="Name"
        confirmLabel="Create"
        busy={busy}
        error={error}
        onSubmit={(name) => void run((a) => a.createFolder(name))}
        onCancel={close}
      />
    );
  } else if (dialog?.kind === "rename") {
    const { entry } = dialog;
    element = (
      <PromptDialog
        title={`Rename "${entry.name}"`}
        label="New name"
        initialValue={entry.name}
        confirmLabel="Rename"
        busy={busy}
        error={error}
        onSubmit={(name) => void run((a) => a.rename(entry, name))}
        onCancel={close}
      />
    );
  } else if (dialog?.kind === "delete") {
    const { entries } = dialog;
    element = (
      <ConfirmDialog
        title={deleteTitle(entries)}
        message={
          (error ? `${error} ` : "") +
          "Folders are deleted with everything inside them. This cannot be undone."
        }
        confirmLabel="Delete"
        destructive
        busy={busy}
        onConfirm={() => void run((a) => a.remove(entries))}
        onCancel={close}
      />
    );
  }

  if (dialog?.kind === "permissions") {
    const { entries } = dialog;
    const [first] = entries;
    element = (
      <PermissionsDialog
        title={
          entries.length === 1 && first
            ? `Permissions of "${first.name}"`
            : `Permissions of ${String(entries.length)} items`
        }
        initialMode={first?.isDirectory ? "755" : "644"}
        busy={busy}
        error={error}
        onSubmit={(mode) =>
          void run(async (a) => {
            await a.changePermissions?.(entries, mode);
          })
        }
        onCancel={close}
      />
    );
  }

  if (dialog?.kind === "search" && actions) {
    element = (
      <SearchDialog
        folder={folder}
        onSearch={actions.search}
        onOpenFolder={openFolder}
        onClose={close}
      />
    );
  } else if (dialog?.kind === "size") {
    const { entry, size } = dialog;
    const counted = `${String(size.files)} files and ${String(size.folders)} folders, ${formatBytes(size.bytes)}`;
    element = (
      <MessageDialog
        title={`Size of "${entry.name}"`}
        message={
          size.truncated ? `${counted}. Counting stopped early.` : counted
        }
        onClose={close}
      />
    );
  }

  if (problem !== null) {
    element = (
      <MessageDialog
        title="Could not finish"
        message={problem}
        onClose={() => {
          setProblem(null);
        }}
      />
    );
  }

  return {
    element,
    newFolder: () => {
      open({ kind: "new-folder" });
    },
    rename: (entry: FileEntry) => {
      open({ kind: "rename", entry });
    },
    edit: (entry: FileEntry) => {
      void run(async (a) => {
        await a.edit?.(entry);
      });
    },
    search: () => {
      open({ kind: "search" });
    },
    measure: (entry: FileEntry) => {
      if (!actions) {
        return;
      }
      actions.folderSize(entry).then(
        (size) => {
          setDialog({ kind: "size", entry, size });
        },
        (failure: unknown) => {
          setProblem(messageOf(failure));
        },
      );
    },
    permissions: (entries: readonly FileEntry[]) => {
      if (entries.length > 0) {
        open({ kind: "permissions", entries });
      }
    },
    remove: (entries: readonly FileEntry[]) => {
      if (entries.length === 0) {
        return;
      }
      if (confirmDelete) {
        open({ kind: "delete", entries });
      } else {
        void run((a) => a.remove(entries));
      }
    },
  };
}
