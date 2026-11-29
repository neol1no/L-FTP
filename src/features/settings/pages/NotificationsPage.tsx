import { Switch } from "../../../components/Switch/Switch";
import { SettingRow } from "../SettingRow";
import { SettingsCard } from "../SettingsCard";
import { SettingsGroup } from "../SettingsGroup";
import type { SettingsApi } from "../useSettings";

export function NotificationsPage({ settings }: { settings: SettingsApi }) {
  const { settings: current, update } = settings;
  return (
    <SettingsGroup title="Notifications">
      <SettingsCard>
        <SettingRow
          title="Transfer results"
          description="Show a message when a transfer finishes or fails."
        >
          <Switch
            label="Show transfer results"
            checked={current.notifyTransfers}
            onChange={(notifyTransfers) => void update({ notifyTransfers })}
          />
        </SettingRow>
      </SettingsCard>
    </SettingsGroup>
  );
}
