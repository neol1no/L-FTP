import { getVersion } from "@tauri-apps/api/app";
import { useEffect, useState } from "react";
import styles from "./Settings.module.css";

export function AboutSettings() {
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    void getVersion().then(setVersion);
  }, []);
  return (
    <>
      <h3 className={styles.heading}>About</h3>
      <p className={styles.hint}>
        L-FTP {version ?? ""}. An open-source FTP and FTPS client, released
        under the MIT License.
      </p>
    </>
  );
}
