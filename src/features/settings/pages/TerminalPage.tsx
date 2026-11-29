import { Select } from "../../../components/Select/Select";
import { SettingRow } from "../SettingRow";
import { SettingsCard } from "../SettingsCard";
import { SettingsGroup } from "../SettingsGroup";
import type { SettingsApi } from "../useSettings";

const FONT_SIZES = [11, 12, 13, 14, 16, 18, 20].map((size) => ({
  value: size,
  label: `${String(size)} px`,
}));

export function TerminalPage({ settings }: { settings: SettingsApi }) {
  const { settings: current, update } = settings;
  return (
    <SettingsGroup title="Terminal">
      <SettingsCard>
        <SettingRow
          title="Font size"
          description="Used by the local terminal and the FTP console."
        >
          <Select
            label="Terminal font size"
            value={current.terminalFontSize}
            options={FONT_SIZES}
            onChange={(terminalFontSize) => void update({ terminalFontSize })}
          />
        </SettingRow>
      </SettingsCard>
    </SettingsGroup>
  );
}
