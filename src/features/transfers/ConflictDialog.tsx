import { useState } from "react";
import { Button } from "../../components/Button/Button";
import { Dialog } from "../../components/Dialog/Dialog";
import type { ConflictInfo, Resolution } from "../../lib/api";
import { formatBytes } from "../../lib/formatBytes";
import styles from "./ConflictDialog.module.css";

interface ConflictDialogProps {
  conflicts: readonly ConflictInfo[];
  busy: boolean;
  onResolve: (resolutions: Resolution[]) => void;
  onCancel: () => void;
}

function describe(size: number | null): string {
  return size === null ? "unknown size" : formatBytes(size);
}

/** Asks what to do about each file that already exists, one at a time. */
export function ConflictDialog({
  conflicts,
  busy,
  onResolve,
  onCancel,
}: ConflictDialogProps) {
  const [answers, setAnswers] = useState<Resolution[]>([]);
  const [applyToAll, setApplyToAll] = useState(false);

  const current = conflicts[answers.length];
  if (!current) {
    return null;
  }
  const remaining = conflicts.length - answers.length;

  function answer(resolution: Resolution) {
    const next = applyToAll
      ? [...answers, ...Array<Resolution>(remaining).fill(resolution)]
      : [...answers, resolution];
    if (next.length >= conflicts.length) {
      onResolve(next);
    } else {
      setAnswers(next);
    }
  }

  return (
    <Dialog title="File already exists" onClose={onCancel} width={500}>
      <p className={styles.intro}>
        <strong className={styles.name}>{current.path}</strong> is already at
        the destination.
      </p>
      <dl className={styles.sizes}>
        <dt>Existing</dt>
        <dd>{describe(current.existingSize)}</dd>
        <dt>Incoming</dt>
        <dd>{describe(current.incomingSize)}</dd>
      </dl>
      {conflicts.length > 1 ? (
        <label className={styles.all}>
          <input
            type="checkbox"
            checked={applyToAll}
            onChange={(event) => {
              setApplyToAll(event.target.checked);
            }}
          />
          Apply to all {remaining} remaining
        </label>
      ) : null}
      <div className={styles.actions}>
        <Button onClick={onCancel}>Cancel transfer</Button>
        <Button
          disabled={busy}
          onClick={() => {
            answer("skip");
          }}
        >
          Skip
        </Button>
        <Button
          disabled={busy}
          onClick={() => {
            answer("rename");
          }}
        >
          Keep both
        </Button>
        <Button
          variant="primary"
          disabled={busy}
          onClick={() => {
            answer("overwrite");
          }}
        >
          Overwrite
        </Button>
      </div>
    </Dialog>
  );
}
