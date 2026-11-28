import type { Accent, ThemeName, ThemeSetting } from "../../lib/appearance";
import { PreviewCard } from "./PreviewCard";
import styles from "./Settings.module.css";
import { ThemePreview } from "./ThemePreview";
import type { SettingsApi } from "./useSettings";

interface AppearanceSettingsProps {
  settings: SettingsApi;
  shownTheme: ThemeName;
}

const SCHEMES: readonly { value: ThemeSetting; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "midnight", label: "Midnight" },
];

const ACCENTS: readonly { value: Accent; label: string }[] = [
  { value: "violet", label: "Violet" },
  { value: "blue", label: "Blue" },
  { value: "green", label: "Green" },
  { value: "orange", label: "Orange" },
];

export function AppearanceSettings({
  settings,
  shownTheme,
}: AppearanceSettingsProps) {
  const { settings: current, update } = settings;
  return (
    <>
      <h3 className={styles.heading}>Theme</h3>
      <div className={styles.cards}>
        {SCHEMES.map(({ value, label }) => (
          <PreviewCard
            key={value}
            label={label}
            selected={current.theme === value}
            onSelect={() => void update({ theme: value })}
          >
            {value === "system" ? (
              <span className={styles.split}>
                <ThemePreview theme="light" accent={current.accent} />
                <span className={styles.splitDark}>
                  <ThemePreview theme="dark" accent={current.accent} />
                </span>
              </span>
            ) : (
              <ThemePreview theme={value} accent={current.accent} />
            )}
          </PreviewCard>
        ))}
      </div>
      <h3 className={styles.heading}>Accent color</h3>
      <div className={styles.cards}>
        {ACCENTS.map(({ value, label }) => (
          <PreviewCard
            key={value}
            label={label}
            selected={current.accent === value}
            onSelect={() => void update({ accent: value })}
          >
            <ThemePreview theme={shownTheme} accent={value} />
          </PreviewCard>
        ))}
      </div>
    </>
  );
}
