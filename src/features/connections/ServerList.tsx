import { Button } from "../../components/Button/Button";
import type { SavedServer } from "../../lib/api";
import styles from "./ServerList.module.css";

interface ServerListProps {
  servers: readonly SavedServer[];
  connecting: boolean;
  onConnect: (server: SavedServer) => void;
  onEdit: (server: SavedServer) => void;
  onDelete: (server: SavedServer) => void;
}

export function ServerList({
  servers,
  connecting,
  onConnect,
  onEdit,
  onDelete,
}: ServerListProps) {
  if (servers.length === 0) {
    return (
      <p className={styles.empty}>
        No saved servers yet. Add one to get started.
      </p>
    );
  }
  return (
    <ul className={styles.list}>
      {servers.map((server) => (
        <li key={server.id} className={styles.item}>
          <div className={styles.summary}>
            <span className={styles.name}>{server.name}</span>
            <span className={styles.address}>
              {server.user}@{server.host}:{server.port}
            </span>
          </div>
          <span
            className={styles.encryption}
            data-encrypted={server.encryption === "ftps"}
          >
            {server.encryption === "ftps" ? "FTPS" : "Plain FTP"}
          </span>
          <Button
            variant="primary"
            disabled={connecting}
            onClick={() => {
              onConnect(server);
            }}
            aria-label={`Connect to ${server.name}`}
          >
            Connect
          </Button>
          <Button
            onClick={() => {
              onEdit(server);
            }}
            aria-label={`Edit ${server.name}`}
          >
            Edit
          </Button>
          <Button
            onClick={() => {
              onDelete(server);
            }}
            aria-label={`Delete ${server.name}`}
          >
            Delete
          </Button>
        </li>
      ))}
    </ul>
  );
}
