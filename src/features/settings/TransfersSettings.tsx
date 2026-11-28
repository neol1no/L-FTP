import styles from "./Settings.module.css";
import type { SettingsApi } from "./useSettings";

const TRANSFER_COUNTS = [1, 2, 3, 4, 5, 6] as const;

export function TransfersSettings({ settings }: { settings: SettingsApi }) {
  const { settings: current, update } = settings;
  return (
    <>
      <h3 className={styles.heading}>Transfers</h3>
      <div className={styles.row}>
        <label htmlFor="settings-concurrency">Transfers at a time</label>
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
    </>
  );
}
