import { Button } from "../../components/Button/Button";
import styles from "./UpdateControls.module.css";
import type { UpdatesApi } from "./useUpdates";

interface UpdateControlsProps {
  updates: UpdatesApi;
}

function describe(updates: UpdatesApi): string {
  switch (updates.phase) {
    case "checking":
      return "Checking…";
    case "available":
      return `Version ${updates.status?.version ?? ""} is available.`;
    case "installing":
      return "Installing the update…";
    case "current":
      return `You have the latest version${updates.status ? ` (${updates.status.currentVersion})` : ""}.`;
    case "failed":
      return updates.problem ?? "Could not check for updates.";
    case "idle":
      return "";
  }
}

/** The manual side of updating, shown with the update settings. */
export function UpdateControls({ updates }: UpdateControlsProps) {
  const busy = updates.phase === "checking" || updates.phase === "installing";
  const text = describe(updates);
  return (
    <div className={styles.controls}>
      <div className={styles.buttons}>
        <Button disabled={busy} onClick={() => void updates.checkNow()}>
          Check for updates
        </Button>
        {updates.phase === "available" ? (
          <Button variant="primary" onClick={() => void updates.install()}>
            Install and restart
          </Button>
        ) : null}
      </div>
      {text ? (
        <p
          className={styles.status}
          data-failed={updates.phase === "failed"}
          role="status"
        >
          {text}
        </p>
      ) : null}
      {updates.phase === "available" && updates.status?.notes ? (
        <pre className={styles.notes}>{updates.status.notes}</pre>
      ) : null}
    </div>
  );
}
