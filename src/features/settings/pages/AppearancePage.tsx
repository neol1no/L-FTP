import { useState } from "react";
import { Button } from "../../../components/Button/Button";
import { Icon } from "../../../components/Icon";
import {
  BUILT_IN_THEMES,
  findTheme,
  resolveMode,
  uniqueThemeId,
  type ColorMode,
  type Theme,
} from "../../../lib/themes";
import { ModeCard } from "../ModeCard";
import { ModePreview } from "../ModePreview";
import { SettingsGroup } from "../SettingsGroup";
import { ThemeCard } from "../ThemeCard";
import { ThemeDialog } from "../ThemeDialog";
import type { SettingsApi } from "../useSettings";
import styles from "./AppearancePage.module.css";

const MODES: readonly { value: ColorMode; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export function AppearancePage({ settings }: { settings: SettingsApi }) {
  const { settings: current, update } = settings;
  const [dialog, setDialog] = useState<"create" | "import" | null>(null);
  const accent = findTheme(current.theme, current.customThemes).accent;
  const shownMode = resolveMode(
    current.mode,
    window.matchMedia("(prefers-color-scheme: light)").matches,
  );
  const everyId = [...BUILT_IN_THEMES, ...current.customThemes].map(
    (theme) => theme.id,
  );

  function addTheme(theme: Omit<Theme, "id">) {
    const created = { ...theme, id: uniqueThemeId(theme.name, everyId) };
    void update({
      customThemes: [...current.customThemes, created],
      theme: created.id,
    });
    setDialog(null);
  }

  function removeTheme(theme: Theme) {
    void update({
      customThemes: current.customThemes.filter(({ id }) => id !== theme.id),
      theme: current.theme === theme.id ? "lftp" : current.theme,
    });
  }

  const themes = [
    ...BUILT_IN_THEMES.map((theme) => ({ theme, custom: false })),
    ...current.customThemes.map((theme) => ({ theme, custom: true })),
  ];

  return (
    <>
      <SettingsGroup title="Mode">
        <div className={styles.modes}>
          {MODES.map(({ value, label }) => (
            <ModeCard
              key={value}
              label={label}
              selected={current.mode === value}
              onSelect={() => void update({ mode: value })}
            >
              {value === "system" ? (
                <span className={styles.split}>
                  <ModePreview mode="light" accent={accent} />
                  <span className={styles.splitDark}>
                    <ModePreview mode="dark" accent={accent} />
                  </span>
                </span>
              ) : (
                <ModePreview mode={value} accent={accent} />
              )}
            </ModeCard>
          ))}
        </div>
      </SettingsGroup>

      <SettingsGroup
        title="Themes"
        action={
          <span className={styles.actions}>
            <Button
              onClick={() => {
                setDialog("create");
              }}
            >
              <span className={styles.buttonLabel}>
                <Icon name="brush" size={14} />
                Create theme
              </span>
            </Button>
            <Button
              onClick={() => {
                setDialog("import");
              }}
            >
              <span className={styles.buttonLabel}>
                <Icon name="plus" size={14} />
                Import theme
              </span>
            </Button>
          </span>
        }
      >
        <div className={styles.themes}>
          {themes.map(({ theme, custom }) => (
            <ThemeCard
              key={theme.id}
              theme={theme}
              custom={custom}
              selected={current.theme === theme.id}
              shownMode={shownMode}
              onSelect={() => void update({ theme: theme.id })}
              onDuplicate={() => {
                addTheme({
                  name: `${theme.name} copy`.slice(0, 30),
                  accent: theme.accent,
                });
              }}
              onDelete={() => {
                removeTheme(theme);
              }}
            />
          ))}
        </div>
      </SettingsGroup>

      {dialog ? (
        <ThemeDialog
          kind={dialog}
          onSave={addTheme}
          onClose={() => {
            setDialog(null);
          }}
        />
      ) : null}
    </>
  );
}
