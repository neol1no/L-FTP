import { getVersion } from "@tauri-apps/api/app";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "../../components/Button/Button";
import { Dialog } from "../../components/Dialog/Dialog";
import type { Accent, ThemeSetting } from "../../lib/appearance";
import styles from "./SettingsDialog.module.css";
import type { SettingsApi } from "./useSettings";

interface SettingsDialogProps {
  settings: SettingsApi;
  /** The update controls, which belong with the other update settings. */
  updates: ReactNode;
  onClose: () => void;
}

const THEMES: readonly { value: ThemeSetting; label: string }[] = [
  { value: "system", label: "System" },
  { value: "dark", label: "Dark" },
  { value: "light", label: "Light" },
  { value: "midnight", label: "Midnight" },
];

const ACCENTS: readonly { value: Accent; label: string; swatch: string }[] = [
  { value: "violet", label: "Violet", swatch: "#b8a9ff" },
  { value: "blue", label: "Blue", swatch: "#8cc4ff" },
  { value: "green", label: "Green", swatch: "#7fdcc0" },
  { value: "orange", label: "Orange", swatch: "#ffb88a" },
];

const TRANSFER_COUNTS = [1, 2, 3, 4, 5, 6] as const;

export function SettingsDialog({
  settings,
  updates,
  onClose,
}: SettingsDialogProps) {
  const { settings: current, update, problem } = settings;
  const [version, setVersion] = useState<string | null>(null);

  useEffect(() => {
    void getVersion().then(setVersion);
  }, []);

  return (
    <Dialog
      title="Settings"
      onClose={onClose}
      width={540}
      footer={
        <Button variant="primary" onClick={onClose}>
          Done
        </Button>
      }
    >
      <section className={styles.section} aria-labelledby="settings-appearance">
        <h3 id="settings-appearance" className={styles.heading}>
          Appearance
        </h3>
        <div className={styles.row}>
          <span className={styles.label}>Theme</span>
          <div className={styles.segments} role="group" aria-label="Theme">
            {THEMES.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                className={styles.segment}
                aria-pressed={current.theme === value}
                onClick={() => void update({ theme: value })}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className={styles.row}>
          <span className={styles.label}>Accent</span>
          <div
            className={styles.swatches}
            role="group"
            aria-label="Accent color"
          >
            {ACCENTS.map(({ value, label, swatch }) => (
              <button
                key={value}
                type="button"
                className={styles.swatch}
                style={{ background: swatch }}
                aria-label={label}
                aria-pressed={current.accent === value}
                title={label}
                onClick={() => void update({ accent: value })}
              />
            ))}
          </div>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="settings-transfers">
        <h3 id="settings-transfers" className={styles.heading}>
          Transfers
        </h3>
        <div className={styles.row}>
          <label className={styles.label} htmlFor="settings-concurrency">
            Transfers at a time
          </label>
          <select
            id="settings-concurrency"
            className={styles.select}
            value={current.concurrentTransfers}
            onChange={(event) =>
              void update({ concurrentTransfers: Number(event.target.value) })
            }
          >
            {TRANSFER_COUNTS.map((count) => (
              <option key={count} value={count}>
                {count}
              </option>
            ))}
          </select>
        </div>
        <p className={styles.hint}>
          Each transfer uses its own connection. Some servers allow only a few.
        </p>
      </section>

      <section className={styles.section} aria-labelledby="settings-updates">
        <h3 id="settings-updates" className={styles.heading}>
          Updates
        </h3>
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
        {updates}
      </section>

      {problem ? (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      ) : null}
      <p className={styles.about}>L-FTP {version ?? ""} · MIT License</p>
    </Dialog>
  );
}
