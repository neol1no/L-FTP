import { useState, type ReactNode } from "react";
import { Button } from "../../components/Button/Button";
import { Dialog } from "../../components/Dialog/Dialog";
import { resolveTheme } from "../../lib/appearance";
import { AboutSettings } from "./AboutSettings";
import { AppearanceSettings } from "./AppearanceSettings";
import styles from "./SettingsDialog.module.css";
import { TransfersSettings } from "./TransfersSettings";
import { UpdateSettings } from "./UpdateSettings";
import type { SettingsApi } from "./useSettings";

interface SettingsDialogProps {
  settings: SettingsApi;
  updates: ReactNode;
  onClose: () => void;
}

type Page = "appearance" | "transfers" | "updates" | "about";

const PAGES: readonly { id: Page; label: string }[] = [
  { id: "appearance", label: "Appearance" },
  { id: "transfers", label: "Transfers" },
  { id: "updates", label: "Updates" },
  { id: "about", label: "About" },
];

export function SettingsDialog({
  settings,
  updates,
  onClose,
}: SettingsDialogProps) {
  const [page, setPage] = useState<Page>("appearance");
  const shownTheme = resolveTheme(
    settings.settings.theme,
    window.matchMedia("(prefers-color-scheme: light)").matches,
  );

  return (
    <Dialog
      title="Settings"
      onClose={onClose}
      width={760}
      footer={
        <Button variant="primary" onClick={onClose}>
          Done
        </Button>
      }
    >
      <div className={styles.layout}>
        <nav className={styles.nav} aria-label="Settings pages">
          {PAGES.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className={styles.navItem}
              aria-current={page === id ? "page" : undefined}
              onClick={() => {
                setPage(id);
              }}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className={styles.content}>
          {page === "appearance" ? (
            <AppearanceSettings settings={settings} shownTheme={shownTheme} />
          ) : null}
          {page === "transfers" ? (
            <TransfersSettings settings={settings} />
          ) : null}
          {page === "updates" ? (
            <UpdateSettings settings={settings} controls={updates} />
          ) : null}
          {page === "about" ? <AboutSettings /> : null}
          {settings.problem ? (
            <p className={styles.problem} role="alert">
              {settings.problem}
            </p>
          ) : null}
        </div>
      </div>
    </Dialog>
  );
}
