import { useState, type SubmitEvent } from "react";
import { Button } from "../../components/Button/Button";
import { Dialog } from "../../components/Dialog/Dialog";
import { Field } from "../../components/Field/Field";
import { BITS, CLASSES, fromOctal, toOctal } from "../../lib/permissions";
import styles from "./PermissionsDialog.module.css";

interface PermissionsDialogProps {
  title: string;
  initialMode: string;
  busy: boolean;
  error: string | null;
  onSubmit: (mode: number) => void;
  onCancel: () => void;
}

/** Sets Unix permissions with checkboxes or an octal number. */
export function PermissionsDialog({
  title,
  initialMode,
  busy,
  error,
  onSubmit,
  onCancel,
}: PermissionsDialogProps) {
  const [octal, setOctal] = useState(initialMode);
  const bits = fromOctal(octal);

  function toggle(index: number) {
    if (bits) {
      setOctal(toOctal(bits.map((on, at) => (at === index ? !on : on))));
    }
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (bits) {
      onSubmit(parseInt(octal, 8));
    }
  }

  return (
    <Dialog title={title} onClose={onCancel} width={420}>
      <form className={styles.form} onSubmit={submit}>
        <div className={styles.grid} role="group" aria-label="Permissions">
          <span />
          {BITS.map((bit) => (
            <span key={bit} className={styles.heading}>
              {bit}
            </span>
          ))}
          {CLASSES.map((group, groupIndex) => (
            <div key={group} className={styles.row}>
              <span className={styles.group}>{group}</span>
              {BITS.map((bit, bitIndex) => (
                <input
                  key={bit}
                  type="checkbox"
                  className={styles.box}
                  aria-label={`${group} ${bit.toLowerCase()}`}
                  checked={bits?.[groupIndex * 3 + bitIndex] ?? false}
                  onChange={() => {
                    toggle(groupIndex * 3 + bitIndex);
                  }}
                />
              ))}
            </div>
          ))}
        </div>
        <Field
          label="Octal"
          value={octal}
          maxLength={3}
          onChange={(event) => {
            setOctal(event.target.value);
          }}
        />
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        <div className={styles.actions}>
          <Button onClick={onCancel}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={busy || !bits}>
            Apply
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
