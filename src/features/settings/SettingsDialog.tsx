import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "../../components/Icon";
import { IconButton } from "../../components/IconButton/IconButton";
import type { SavedServer } from "../../lib/api";
import styles from "./SettingsDialog.module.css";
import type { SettingsApi } from "./useSettings";
import { AboutPage } from "./pages/AboutPage";
import { AppearancePage } from "./pages/AppearancePage";
import { CertificatesPage } from "./pages/CertificatesPage";
import { GeneralPage } from "./pages/GeneralPage";
import { KeybindingsPage } from "./pages/KeybindingsPage";
import { NotificationsPage } from "./pages/NotificationsPage";
import { SavedServersPage } from "./pages/SavedServersPage";
import { TerminalPage } from "./pages/TerminalPage";
import { UpdatesPage } from "./pages/UpdatesPage";

interface SettingsDialogProps {
  settings: SettingsApi;
  initialPage: PageId;
  updateControls: ReactNode;
  servers: readonly SavedServer[];
  onImported: () => void;
  onNewServer: () => void;
  onEditServer: (server: SavedServer) => void;
  onDeleteServer: (server: SavedServer) => void;
  onClose: () => void;
}

export type PageId =
  | "general"
  | "appearance"
  | "keybindings"
  | "terminal"
  | "notifications"
  | "servers"
  | "certificates"
  | "updates"
  | "about";

interface NavGroup {
  title: string | null;
  pages: readonly { id: PageId; label: string; icon: IconName }[];
}

const NAV: readonly NavGroup[] = [
  {
    title: null,
    pages: [
      { id: "general", label: "General", icon: "settings" },
      { id: "appearance", label: "Appearance", icon: "palette" },
      { id: "keybindings", label: "Keybindings", icon: "keyboard" },
      { id: "terminal", label: "Terminal", icon: "terminal" },
    ],
  },
  {
    title: "Files",
    pages: [{ id: "notifications", label: "Notifications", icon: "bell" }],
  },
  {
    title: "Servers",
    pages: [
      { id: "servers", label: "Saved servers", icon: "server" },
      { id: "certificates", label: "Certificates", icon: "shield" },
    ],
  },
  {
    title: "App",
    pages: [
      { id: "updates", label: "Updates", icon: "up" },
      { id: "about", label: "About", icon: "info" },
    ],
  },
];

export function SettingsDialog({
  settings,
  initialPage,
  updateControls,
  servers,
  onImported,
  onNewServer,
  onEditServer,
  onDeleteServer,
  onClose,
}: SettingsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [page, setPage] = useState<PageId>(initialPage);
  const [search, setSearch] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
  }, []);

  const needle = search.trim().toLowerCase();
  const groups = NAV.map((group) => ({
    ...group,
    pages: group.pages.filter(({ label }) =>
      label.toLowerCase().includes(needle),
    ),
  })).filter((group) => group.pages.length > 0);
  const title =
    NAV.flatMap((group) => group.pages).find(({ id }) => id === page)?.label ??
    "";

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-label="Settings"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === "/" && document.activeElement !== searchRef.current) {
          event.preventDefault();
          searchRef.current?.focus();
        }
      }}
    >
      <nav className={styles.nav} aria-label="Settings pages">
        <label className={styles.search}>
          <Icon name="search" size={15} />
          <input
            ref={searchRef}
            value={search}
            placeholder="Search"
            aria-label="Search settings"
            onChange={(event) => {
              setSearch(event.target.value);
            }}
          />
          <kbd className={styles.slash}>/</kbd>
        </label>
        {groups.map((group) => (
          <div key={group.title ?? "main"} className={styles.group}>
            {group.title ? (
              <div className={styles.groupTitle}>{group.title}</div>
            ) : null}
            {group.pages.map(({ id, label, icon }) => (
              <button
                key={id}
                type="button"
                className={styles.navItem}
                aria-current={page === id ? "page" : undefined}
                onClick={() => {
                  setPage(id);
                }}
              >
                <Icon name={icon} size={16} />
                {label}
              </button>
            ))}
          </div>
        ))}
      </nav>
      <div className={styles.main}>
        <header className={styles.header}>
          <div className={styles.crumbs}>
            <span className={styles.crumb}>Settings</span>
            <span className={styles.slashSep}>/</span>
            <h2 className={styles.title}>{title}</h2>
          </div>
          {page === "general" ? (
            <button
              type="button"
              className={styles.restore}
              onClick={() => void settings.restoreDefaults()}
            >
              <Icon name="refresh" size={14} />
              Restore defaults
            </button>
          ) : null}
          <IconButton icon="close" label="Close settings" onClick={onClose} />
        </header>
        <div className={styles.content}>
          <div className={styles.page}>
            {page === "general" ? <GeneralPage settings={settings} /> : null}
            {page === "appearance" ? (
              <AppearancePage settings={settings} />
            ) : null}
            {page === "keybindings" ? <KeybindingsPage /> : null}
            {page === "terminal" ? <TerminalPage settings={settings} /> : null}
            {page === "notifications" ? (
              <NotificationsPage settings={settings} />
            ) : null}
            {page === "servers" ? (
              <SavedServersPage
                servers={servers}
                onImported={onImported}
                onNew={onNewServer}
                onEdit={onEditServer}
                onDelete={onDeleteServer}
              />
            ) : null}
            {page === "certificates" ? <CertificatesPage /> : null}
            {page === "updates" ? (
              <UpdatesPage settings={settings} controls={updateControls} />
            ) : null}
            {page === "about" ? <AboutPage /> : null}
            {settings.problem ? (
              <p className={styles.problem} role="alert">
                {settings.problem}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </dialog>
  );
}
