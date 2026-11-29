import type { ReactNode } from "react";
import { Switch } from "../../../components/Switch/Switch";
import { SettingRow } from "../SettingRow";
import { SettingsCard } from "../SettingsCard";
import { SettingsGroup } from "../SettingsGroup";
import type { SettingsApi } from "../useSettings";
import styles from "./Pages.module.css";

interface UpdatesPageProps {
  settings: SettingsApi;
  controls: ReactNode;
}

export function UpdatesPage({ settings, controls }: UpdatesPageProps) {
  const { settings: current, update } = settings;
  return (
    <SettingsGroup title="Updates">
      <SettingsCard>
        <SettingRow
          title="Check for new releases"
          description="Look for a newer release on GitHub when the app starts."
        >
          <Switch
            label="Check for new releases"
            checked={current.checkForUpdates}
            onChange={(checkForUpdates) => void update({ checkForUpdates })}
          />
        </SettingRow>
        <SettingRow
          title="Install automatically"
          description="Install a new release without asking first."
        >
          <Switch
            label="Install new releases automatically"
            checked={current.installUpdatesAutomatically}
            disabled={!current.checkForUpdates}
            onChange={(installUpdatesAutomatically) =>
              void update({ installUpdatesAutomatically })
            }
          />
        </SettingRow>
      </SettingsCard>
      {controls}
      <p className={styles.hint}>
        Checking contacts GitHub. Updates are signed and verified before they
        are installed.
      </p>
    </SettingsGroup>
  );
}
