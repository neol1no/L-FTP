import { Button } from "../../components/Button/Button";
import { Dialog } from "../../components/Dialog/Dialog";
import type { CertificateInfo } from "../../lib/api";
import styles from "./CertificatePrompt.module.css";

interface CertificatePromptProps {
  certificate: CertificateInfo;
  busy: boolean;
  onTrust: () => void;
  onCancel: () => void;
}

function formatExpiry(secondsSinceEpoch: number): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "long" }).format(
    new Date(secondsSinceEpoch * 1000),
  );
}

export function CertificatePrompt({
  certificate,
  busy,
  onTrust,
  onCancel,
}: CertificatePromptProps) {
  const isHostKey = certificate.expiresAt === 0;
  const target = `${certificate.host}:${String(certificate.port)}`;
  return (
    <Dialog
      title={isHostKey ? "Trust this host key?" : "Trust this certificate?"}
      onClose={onCancel}
      width={560}
      footer={
        <>
          <Button onClick={onCancel}>Cancel</Button>
          <Button variant="primary" onClick={onTrust} disabled={busy}>
            Trust and connect
          </Button>
        </>
      }
    >
      <p className={styles.intro}>
        The {isHostKey ? "host key" : "certificate"} from{" "}
        <strong>{target}</strong> could not be verified. {certificate.reason}{" "}
        Only continue if you recognize the fingerprint below. The app will ask
        again if it changes.
      </p>
      <dl className={styles.details}>
        <dt>Host</dt>
        <dd>{target}</dd>
        <dt>{isHostKey ? "Key" : "Issued to"}</dt>
        <dd>{certificate.subject}</dd>
        {isHostKey ? null : (
          <>
            <dt>Issued by</dt>
            <dd>{certificate.issuer}</dd>
            <dt>Expires</dt>
            <dd>{formatExpiry(certificate.expiresAt)}</dd>
          </>
        )}
        <dt>SHA-256</dt>
        <dd className={styles.fingerprint}>{certificate.fingerprintSha256}</dd>
      </dl>
    </Dialog>
  );
}
