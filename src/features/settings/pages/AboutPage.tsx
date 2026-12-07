import { getVersion } from "@tauri-apps/api/app";
import { useEffect, useState } from "react";
import { AppMark } from "../../../components/AppMark";
import { SettingsGroup } from "../SettingsGroup";
import styles from "./Pages.module.css";

export function AboutPage() {
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    void getVersion().then(setVersion);
  }, []);
  return (
    <SettingsGroup title="About">
      <div className={styles.about}>
        <AppMark />
        <div>
          <div className={styles.name}>L-FTP {version ?? ""}</div>
          <p className={styles.hint}>
            An open-source FTP, FTPS and SFTP client, released under the MIT
            License.
          </p>
        </div>
      </div>
    </SettingsGroup>
  );
}
