import { useState, type SubmitEvent } from "react";
import { Button } from "../Button/Button";
import { Dialog } from "../Dialog/Dialog";
import { Field } from "../Field/Field";
import styles from "./PromptDialog.module.css";

interface PromptDialogProps {
  title: string;
  label: string;
  initialValue?: string;
  confirmLabel: string;
  busy?: boolean;
  error?: string | null;
  onSubmit: (value: string) => void;
  onCancel: () => void;
}

/** Asks for one line of text, such as a folder name. */
export function PromptDialog({
  title,
  label,
  initialValue = "",
  confirmLabel,
  busy = false,
  error = null,
  onSubmit,
  onCancel,
}: PromptDialogProps) {
  const [value, setValue] = useState(initialValue);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (value.trim() !== "") {
      onSubmit(value);
    }
  }

  return (
    <Dialog title={title} onClose={onCancel} width={420}>
      <form className={styles.form} onSubmit={submit}>
        <Field
          label={label}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
          }}
          onFocus={(event) => {
            event.target.select();
          }}
          autoFocus
        />
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        <div className={styles.actions}>
          <Button onClick={onCancel}>Cancel</Button>
          <Button
            type="submit"
            variant="primary"
            disabled={busy || value.trim() === ""}
          >
            {confirmLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
