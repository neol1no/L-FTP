import type { ReactNode } from "react";
import styles from "./Settings.module.css";
import type { SettingsApi } from "./useSettings";

interface UpdateSettingsProps {
  settings: SettingsApi;
  controls: ReactNode;
}

export function UpdateSettings({ settings, controls }: UpdateSettingsProps) {
  const { settings: current, update } = settings;
  return (
    <>
      <h3 className={styles.heading}>Updates</h3>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={current.checkForUpdates}
          onChange={(event) =>
            void update({ checkForUpdates: event.target.checked })
          }
        />
        Check for new releases when the app starts
      </label>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={current.installUpdatesAutomatically}
          disabled={!current.checkForUpdates}
          onChange={(event) =>
            void update({ installUpdatesAutomatically: event.target.checked })
          }
        />
        Install new releases automatically
      </label>
      {controls}
      <p className={styles.hint}>
        Checking contacts GitHub. Updates are signed and verified before they
        are installed.
      </p>
    </>
  );
}
