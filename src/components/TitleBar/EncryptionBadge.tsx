import type { Encryption } from "../../lib/workspace";
import { Icon } from "../Icon";
import styles from "./EncryptionBadge.module.css";

interface EncryptionBadgeProps {
  encryption: Encryption;
}

export function EncryptionBadge({ encryption }: EncryptionBadgeProps) {
  const isEncrypted = encryption === "ftps";
  return (
    <span
      className={styles.badge}
      data-encrypted={isEncrypted}
      title={isEncrypted ? "Encrypted with TLS" : "Not encrypted"}
    >
      <Icon name={isEncrypted ? "lock" : "warning"} size={12} />
      {isEncrypted ? "FTPS, encrypted" : "Plain FTP, not encrypted"}
    </span>
  );
}
