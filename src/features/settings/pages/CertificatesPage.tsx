import { useCallback, useEffect, useState } from "react";
import { Button } from "../../../components/Button/Button";
import { api, type TrustedCertificate } from "../../../lib/api";
import { SettingRow } from "../SettingRow";
import { SettingsCard } from "../SettingsCard";
import { SettingsGroup } from "../SettingsGroup";
import styles from "./Pages.module.css";

function splitHostAndPort(key: string): { host: string; port: number } | null {
  const separator = key.lastIndexOf(":");
  const port = Number(key.slice(separator + 1));
  if (separator < 1 || !Number.isInteger(port)) {
    return null;
  }
  return { host: key.slice(0, separator), port };
}

export function CertificatesPage() {
  const [certificates, setCertificates] = useState<TrustedCertificate[] | null>(
    null,
  );
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(() => {
    api.listTrustedCertificates().then(setCertificates, (error: unknown) => {
      setProblem(
        error instanceof Error
          ? error.message
          : "Could not read the trusted certificates.",
      );
    });
  }, []);

  useEffect(load, [load]);

  async function forget(certificate: TrustedCertificate) {
    const target = splitHostAndPort(certificate.host);
    if (!target) {
      return;
    }
    try {
      await api.forgetCertificate(target.host, target.port);
      load();
    } catch (error) {
      setProblem(
        error instanceof Error ? error.message : "Could not forget it.",
      );
    }
  }

  return (
    <SettingsGroup title="Certificates">
      <p className={styles.hint}>
        Servers whose certificate you chose to trust. The app asks again if a
        server presents a different one.
      </p>
      {problem ? (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      ) : null}
      {certificates?.length === 0 ? (
        <p className={styles.empty}>No trusted certificates.</p>
      ) : null}
      {certificates && certificates.length > 0 ? (
        <SettingsCard>
          {certificates.map((certificate) => (
            <SettingRow
              key={certificate.host}
              title={certificate.host}
              description={`SHA-256 ${certificate.fingerprint}`}
            >
              <Button
                onClick={() => {
                  void forget(certificate);
                }}
              >
                Forget
              </Button>
            </SettingRow>
          ))}
        </SettingsCard>
      ) : null}
    </SettingsGroup>
  );
}
