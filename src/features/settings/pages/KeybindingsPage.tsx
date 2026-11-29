import { SHORTCUT_GROUPS } from "../../../lib/shortcuts";
import { SettingRow } from "../SettingRow";
import { SettingsCard } from "../SettingsCard";
import { SettingsGroup } from "../SettingsGroup";
import styles from "./KeybindingsPage.module.css";

export function KeybindingsPage() {
  return (
    <>
      {SHORTCUT_GROUPS.map((group) => (
        <SettingsGroup key={group.title} title={group.title}>
          <SettingsCard>
            {group.shortcuts.map((shortcut) => (
              <SettingRow key={shortcut.action} title={shortcut.action}>
                <span className={styles.keys}>
                  {shortcut.keys.split(" ").map((key) => (
                    <kbd key={key} className={styles.key}>
                      {key}
                    </kbd>
                  ))}
                </span>
              </SettingRow>
            ))}
          </SettingsCard>
        </SettingsGroup>
      ))}
    </>
  );
}
