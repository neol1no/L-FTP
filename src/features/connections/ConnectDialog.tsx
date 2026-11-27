import { useState } from "react";
import { Button } from "../../components/Button/Button";
import { ConfirmDialog } from "../../components/ConfirmDialog/ConfirmDialog";
import { Dialog } from "../../components/Dialog/Dialog";
import type { SavedServer, ServerInput } from "../../lib/api";
import styles from "./ConnectDialog.module.css";
import { PasswordPrompt } from "./PasswordPrompt";
import { ServerForm } from "./ServerForm";
import { ServerList } from "./ServerList";

type View =
  | { kind: "list" }
  | { kind: "form"; server: SavedServer | null }
  | { kind: "password"; server: SavedServer }
  | { kind: "delete"; server: SavedServer };

interface ConnectDialogProps {
  servers: readonly SavedServer[];
  connecting: boolean;
  connectError: string | null;
  onConnect: (server: SavedServer, password: string | null) => void;
  onSave: (server: ServerInput, password: string | null) => Promise<void>;
  onDelete: (server: SavedServer) => Promise<void>;
  onClose: () => void;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}

export function ConnectDialog({
  servers,
  connecting,
  connectError,
  onConnect,
  onSave,
  onDelete,
  onClose,
}: ConnectDialogProps) {
  const [view, setView] = useState<View>({ kind: "list" });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  function connect(server: SavedServer) {
    if (server.hasPassword) {
      onConnect(server, null);
    } else {
      setView({ kind: "password", server });
    }
  }

  async function save(server: ServerInput, password: string | null) {
    setSaving(true);
    setFormError(null);
    try {
      await onSave(server, password);
      setView({ kind: "list" });
    } catch (error) {
      setFormError(messageOf(error));
    } finally {
      setSaving(false);
    }
  }

  async function remove(server: SavedServer) {
    setSaving(true);
    try {
      await onDelete(server);
      setView({ kind: "list" });
    } catch (error) {
      setFormError(messageOf(error));
      setView({ kind: "list" });
    } finally {
      setSaving(false);
    }
  }

  if (view.kind === "delete") {
    const server = view.server;
    return (
      <ConfirmDialog
        title={`Delete ${server.name}?`}
        message="The saved server and its password are removed from this computer. Files on the server are not touched."
        confirmLabel="Delete"
        destructive
        busy={saving}
        onConfirm={() => void remove(server)}
        onCancel={() => {
          setView({ kind: "list" });
        }}
      />
    );
  }

  const title =
    view.kind === "form"
      ? view.server
        ? "Edit server"
        : "New server"
      : view.kind === "password"
        ? "Enter password"
        : "Connect to a server";

  return (
    <Dialog
      title={title}
      onClose={onClose}
      footer={
        view.kind === "list" ? (
          <>
            <Button onClick={onClose}>Close</Button>
            <Button
              variant="primary"
              onClick={() => {
                setFormError(null);
                setView({ kind: "form", server: null });
              }}
            >
              New server
            </Button>
          </>
        ) : undefined
      }
    >
      {view.kind === "list" ? (
        <>
          <ServerList
            servers={servers}
            connecting={connecting}
            onConnect={connect}
            onEdit={(server) => {
              setFormError(null);
              setView({ kind: "form", server });
            }}
            onDelete={(server) => {
              setView({ kind: "delete", server });
            }}
          />
          {connecting ? <p className={styles.status}>Connecting…</p> : null}
          {connectError ? (
            <p className={styles.error} role="alert">
              {connectError}
            </p>
          ) : null}
        </>
      ) : null}
      {view.kind === "form" ? (
        <ServerForm
          server={view.server}
          error={formError}
          busy={saving}
          onSave={(server, password) => void save(server, password)}
          onCancel={() => {
            setView({ kind: "list" });
          }}
        />
      ) : null}
      {view.kind === "password" ? (
        <PasswordPrompt
          server={view.server}
          busy={connecting}
          error={connectError}
          onSubmit={(password) => {
            onConnect(view.server, password);
          }}
          onCancel={() => {
            setView({ kind: "list" });
          }}
        />
      ) : null}
    </Dialog>
  );
}
