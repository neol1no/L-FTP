import { useEffect, useState } from "react";
import { Button } from "../../../components/Button/Button";
import { IconButton } from "../../../components/IconButton/IconButton";
import { Field } from "../../../components/Field/Field";
import { api, type ImportSummary, type SavedServer } from "../../../lib/api";
import { SettingRow } from "../SettingRow";
import { SettingsCard } from "../SettingsCard";
import { SettingsGroup } from "../SettingsGroup";
import styles from "./Pages.module.css";

interface SavedServersPageProps {
  servers: readonly SavedServer[];
  onImported: () => void;
  onNew: () => void;
  onEdit: (server: SavedServer) => void;
  onDelete: (server: SavedServer) => void;
}

export function SavedServersPage({
  servers,
  onImported,
  onNew,
  onEdit,
  onDelete,
}: SavedServersPageProps) {
  const [path, setPath] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportSummary | string | null>(null);

  useEffect(() => {
    void api.filezillaSitesPath().then((found) => {
      if (found) {
        setPath(found);
      }
    });
  }, []);

  async function importSites() {
    setBusy(true);
    setResult(null);
    try {
      setResult(await api.importFilezillaSites(path));
      onImported();
    } catch (failure) {
      setResult(
        failure instanceof Error ? failure.message : "The import failed.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <SettingsGroup
        title="Saved servers"
        action={<Button onClick={onNew}>New server</Button>}
      >
        {servers.length === 0 ? (
          <p className={styles.empty}>No servers saved yet.</p>
        ) : (
          <SettingsCard>
            {servers.map((server) => (
              <SettingRow
                key={server.id}
                title={server.name}
                description={`${server.user}@${server.host}, port ${String(server.port)}${server.encryption === "plain" ? ", plain FTP" : server.encryption === "sftp" ? ", SFTP" : ""}`}
              >
                <span className={styles.actions}>
                  <IconButton
                    icon="pencil"
                    label={`Edit ${server.name}`}
                    onClick={() => {
                      onEdit(server);
                    }}
                  />
                  <IconButton
                    icon="trash"
                    label={`Delete ${server.name}`}
                    onClick={() => {
                      onDelete(server);
                    }}
                  />
                </span>
              </SettingRow>
            ))}
          </SettingsCard>
        )}
      </SettingsGroup>
      <SettingsGroup title="Import from FileZilla">
        <SettingsCard>
          <div className={styles.import}>
            <Field
              label="Site list"
              value={path}
              placeholder="sitemanager.xml"
              hint="Reads the servers and folders. Passwords are not copied, you enter them when you connect."
              onChange={(event) => {
                setPath(event.target.value);
              }}
            />
            <Button
              onClick={() => {
                void importSites();
              }}
              disabled={busy || path.trim() === ""}
            >
              Import
            </Button>
          </div>
          {typeof result === "string" ? (
            <p className={styles.empty} role="alert">
              {result}
            </p>
          ) : null}
          {result !== null && typeof result !== "string" ? (
            <div className={styles.empty} role="status">
              <p>{`Imported ${String(result.imported)} servers.`}</p>
              {result.skipped.map((line) => (
                <p key={line}>{`Left out: ${line}.`}</p>
              ))}
            </div>
          ) : null}
        </SettingsCard>
      </SettingsGroup>
    </>
  );
}
