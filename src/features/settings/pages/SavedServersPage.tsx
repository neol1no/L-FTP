import { Button } from "../../../components/Button/Button";
import { IconButton } from "../../../components/IconButton/IconButton";
import type { SavedServer } from "../../../lib/api";
import { SettingRow } from "../SettingRow";
import { SettingsCard } from "../SettingsCard";
import { SettingsGroup } from "../SettingsGroup";
import styles from "./Pages.module.css";

interface SavedServersPageProps {
  servers: readonly SavedServer[];
  onNew: () => void;
  onEdit: (server: SavedServer) => void;
  onDelete: (server: SavedServer) => void;
}

export function SavedServersPage({
  servers,
  onNew,
  onEdit,
  onDelete,
}: SavedServersPageProps) {
  return (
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
              description={`${server.user}@${server.host}, port ${String(server.port)}${server.encryption === "plain" ? ", plain FTP" : ""}`}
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
  );
}
