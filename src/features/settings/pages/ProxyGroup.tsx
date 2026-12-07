import { useState } from "react";
import { Button } from "../../../components/Button/Button";
import { Field } from "../../../components/Field/Field";
import { Select } from "../../../components/Select/Select";
import type { Proxy } from "../../../lib/api";
import { SettingRow } from "../SettingRow";
import { SettingsCard } from "../SettingsCard";
import { SettingsGroup } from "../SettingsGroup";
import type { SettingsApi } from "../useSettings";
import styles from "./Pages.module.css";

const KINDS: readonly { value: Proxy["kind"]; label: string }[] = [
  { value: "none", label: "No proxy" },
  { value: "socks5", label: "SOCKS5" },
  { value: "http", label: "HTTP (CONNECT)" },
];

/** The proxy SFTP connections go through. It is saved with the button, not while typing. */
export function ProxyGroup({ settings }: { settings: SettingsApi }) {
  const saved = settings.settings.proxy;
  const [kind, setKind] = useState(saved.kind);
  const [host, setHost] = useState(saved.host);
  const [port, setPort] = useState(String(saved.port));
  const parsedPort = Number(port);
  const valid =
    kind === "none" ||
    (host.trim() !== "" &&
      Number.isInteger(parsedPort) &&
      parsedPort >= 1 &&
      parsedPort <= 65535);

  return (
    <SettingsGroup title="Proxy">
      <SettingsCard>
        <SettingRow
          title="SFTP proxy"
          description="Only SFTP connections use it. FTP and FTPS connect directly, because FTP opens extra connections a proxy cannot follow."
        >
          <Select
            label="SFTP proxy"
            value={kind}
            options={KINDS}
            onChange={setKind}
          />
        </SettingRow>
        {kind === "none" ? null : (
          <div className={styles.import}>
            <Field
              label="Proxy address"
              value={host}
              placeholder="127.0.0.1"
              onChange={(event) => {
                setHost(event.target.value);
              }}
            />
            <Field
              label="Port"
              value={port}
              inputMode="numeric"
              onChange={(event) => {
                setPort(event.target.value);
              }}
            />
          </div>
        )}
        <div className={styles.import}>
          <span />
          <Button
            disabled={!valid}
            onClick={() => {
              void settings.update({
                proxy: { kind, host: host.trim(), port: parsedPort || 1080 },
              });
            }}
          >
            Save proxy
          </Button>
        </div>
      </SettingsCard>
    </SettingsGroup>
  );
}
