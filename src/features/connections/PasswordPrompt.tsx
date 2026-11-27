import { useState, type SubmitEvent } from "react";
import { Button } from "../../components/Button/Button";
import { Field } from "../../components/Field/Field";
import type { SavedServer } from "../../lib/api";
import styles from "./PasswordPrompt.module.css";

interface PasswordPromptProps {
  server: SavedServer;
  busy: boolean;
  error: string | null;
  onSubmit: (password: string) => void;
  onCancel: () => void;
}

export function PasswordPrompt({
  server,
  busy,
  error,
  onSubmit,
  onCancel,
}: PasswordPromptProps) {
  const [password, setPassword] = useState("");

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit(password);
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <p className={styles.intro}>
        No password is saved for <strong>{server.name}</strong>. Enter the
        password for {server.user} to connect. It is not saved.
      </p>
      <Field
        label="Password"
        type="password"
        value={password}
        onChange={(event) => {
          setPassword(event.target.value);
        }}
        autoFocus
      />
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      <div className={styles.actions}>
        <Button onClick={onCancel}>Back</Button>
        <Button type="submit" variant="primary" disabled={busy}>
          Connect
        </Button>
      </div>
    </form>
  );
}
