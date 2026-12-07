import { useState, type SubmitEvent } from "react";
import { Button } from "../../components/Button/Button";
import { Field } from "../../components/Field/Field";
import type { SavedServer, ServerInput } from "../../lib/api";
import type { Encryption } from "../../lib/workspace";
import styles from "./ServerForm.module.css";

const DEFAULT_PORTS: Record<Encryption, number> = {
  ftps: 21,
  plain: 21,
  sftp: 22,
};

interface ServerFormProps {
  server: SavedServer | null;
  /** What a new server starts with. */
  defaults: { encryption: Encryption; host: string };
  submitLabel: string;
  error: string | null;
  busy: boolean;
  onSave: (server: ServerInput, password: string | null) => void;
  onCancel: () => void;
}

export function ServerForm({
  server,
  defaults,
  submitLabel,
  error,
  busy,
  onSave,
  onCancel,
}: ServerFormProps) {
  const [name, setName] = useState(server?.name ?? "");
  const [host, setHost] = useState(server?.host ?? defaults.host);
  const [port, setPort] = useState(
    String(server?.port ?? DEFAULT_PORTS[defaults.encryption]),
  );
  const [user, setUser] = useState(server?.user ?? "");
  const [password, setPassword] = useState("");
  const [encryption, setEncryption] = useState<Encryption>(
    server?.encryption ?? defaults.encryption,
  );
  const [startFolder, setStartFolder] = useState(server?.startFolder ?? "");
  const [keyPath, setKeyPath] = useState(server?.keyPath ?? "");
  const [group, setGroup] = useState(server?.group ?? "");
  const [plainConfirmed, setPlainConfirmed] = useState(
    server?.plainFtpConfirmed ?? false,
  );

  const parsedPort = Number(port);
  const portIsValid =
    Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535;
  const needsConfirmation = encryption === "plain" && !plainConfirmed;
  const canSave =
    name.trim() !== "" &&
    host.trim() !== "" &&
    user.trim() !== "" &&
    portIsValid &&
    !needsConfirmation &&
    !busy;

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) {
      return;
    }
    onSave(
      {
        id: server?.id ?? null,
        name,
        host,
        port: parsedPort,
        user,
        encryption,
        startFolder,
        group,
        keyPath: encryption === "sftp" ? keyPath : "",
        plainFtpConfirmed: encryption === "plain" && plainConfirmed,
      },
      password === "" ? null : password,
    );
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <Field
        label="Name"
        value={name}
        onChange={(event) => {
          setName(event.target.value);
        }}
        placeholder="My website"
        autoFocus
      />
      <div className={styles.row}>
        <Field
          label="Host"
          className={styles.grow}
          value={host}
          onChange={(event) => {
            setHost(event.target.value);
          }}
          placeholder="ftp.example.com"
        />
        <Field
          label="Port"
          className={styles.port}
          value={port}
          inputMode="numeric"
          onChange={(event) => {
            setPort(event.target.value);
          }}
          aria-invalid={!portIsValid}
        />
      </div>
      <div className={styles.row}>
        <Field
          label="User"
          className={styles.grow}
          value={user}
          onChange={(event) => {
            setUser(event.target.value);
          }}
        />
        <Field
          label="Password"
          className={styles.grow}
          type="password"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
          }}
          placeholder={server?.hasPassword ? "Saved in the keychain" : ""}
          hint={
            server?.hasPassword
              ? "Leave empty to keep the saved password."
              : "Stored in the Windows Credential Manager."
          }
        />
      </div>
      <div className={styles.choice}>
        <label htmlFor="encryption" className={styles.choiceLabel}>
          Encryption
        </label>
        <select
          id="encryption"
          className={styles.select}
          value={encryption}
          onChange={(event) => {
            const next = event.target.value;
            const chosen =
              next === "plain" || next === "sftp" ? next : ("ftps" as const);
            // Keep the standard port in step unless the user typed another.
            if (port === String(DEFAULT_PORTS[encryption])) {
              setPort(String(DEFAULT_PORTS[chosen]));
            }
            setEncryption(chosen);
          }}
        >
          <option value="ftps">FTPS, explicit (recommended)</option>
          <option value="plain">Plain FTP, not encrypted</option>
          <option value="sftp">SFTP, over SSH</option>
        </select>
      </div>
      {encryption === "sftp" ? (
        <Field
          label="Private key file"
          value={keyPath}
          onChange={(event) => {
            setKeyPath(event.target.value);
          }}
          placeholder="C:\Users\you\.ssh\id_ed25519"
          hint="Optional. When set, the password above is the key's passphrase."
        />
      ) : null}
      {encryption === "plain" ? (
        <div className={styles.warning} role="alert">
          <p>
            Plain FTP sends your password and files in the clear. Anyone on the
            network path can read them.
          </p>
          <label className={styles.confirm}>
            <input
              type="checkbox"
              checked={plainConfirmed}
              onChange={(event) => {
                setPlainConfirmed(event.target.checked);
              }}
            />
            I understand and want to connect without encryption
          </label>
        </div>
      ) : null}
      <Field
        label="Group"
        value={group}
        onChange={(event) => {
          setGroup(event.target.value);
        }}
        placeholder="Work"
        hint="Optional. Servers with the same group are listed together."
      />
      <Field
        label="Start folder"
        value={startFolder}
        onChange={(event) => {
          setStartFolder(event.target.value);
        }}
        placeholder="/"
        hint="Optional. The server's home folder is used when empty."
      />
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      <div className={styles.actions}>
        <Button onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={!canSave}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
