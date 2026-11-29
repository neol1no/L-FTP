import { useState } from "react";
import { Dialog } from "../../components/Dialog/Dialog";
import type { SavedServer, ServerInput } from "../../lib/api";
import type { Encryption } from "../../lib/workspace";
import { ServerForm } from "./ServerForm";

interface ServerDialogProps {
  server: SavedServer | null;
  /** True when the server is only used for this connection. */
  quick: boolean;
  defaults: { encryption: Encryption; host: string };
  onSubmit: (server: ServerInput, password: string | null) => Promise<void>;
  onClose: () => void;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}

export function ServerDialog({
  server,
  quick,
  defaults,
  onSubmit,
  onClose,
}: ServerDialogProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(input: ServerInput, password: string | null) {
    setBusy(true);
    setError(null);
    try {
      await onSubmit(input, password);
    } catch (failure) {
      setError(messageOf(failure));
      setBusy(false);
    }
  }

  let title = "New server";
  if (server) {
    title = "Edit server";
  } else if (quick) {
    title = "Quick connect";
  }

  return (
    <Dialog title={title} onClose={onClose}>
      <ServerForm
        server={server}
        defaults={defaults}
        submitLabel={quick ? "Connect" : "Save server"}
        error={error}
        busy={busy}
        onSave={(input, password) => void submit(input, password)}
        onCancel={onClose}
      />
    </Dialog>
  );
}
