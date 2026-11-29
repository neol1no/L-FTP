import { useState } from "react";
import { ConfirmDialog } from "../../components/ConfirmDialog/ConfirmDialog";
import { MessageDialog } from "../../components/MessageDialog/MessageDialog";
import { PromptDialog } from "../../components/PromptDialog/PromptDialog";
import type { FileEntry } from "../../lib/fileEntry";

/** What a pane can do to its own folder. Each pane supplies the real work. */
export interface PaneActions {
  createFolder: (name: string) => Promise<void>;
  rename: (entry: FileEntry, newName: string) => Promise<void>;
  remove: (entries: readonly FileEntry[]) => Promise<void>;
}

type ActiveDialog =
  | { kind: "new-folder" }
  | { kind: "rename"; entry: FileEntry }
  | { kind: "delete"; entries: readonly FileEntry[] };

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
