import { useState } from "react";
import { Icon, type IconName } from "../../components/Icon";
import { breadcrumbs } from "../../lib/breadcrumbs";
import styles from "./PathBar.module.css";

interface PathBarProps {
  icon: IconName;
  /** Shown when there is no folder yet, such as before connecting. */
  place: string;
  path: string | null;
  /** Null when the pane cannot be navigated, for example while disconnected. */
  onNavigate: ((path: string) => void) | null;
}

/**
 * The folder path as clickable steps. Clicking the empty part turns it into
 * a text field, so a path can be typed or pasted.
 */
export function PathBar({ icon, place, path, onNavigate }: PathBarProps) {
  const [draft, setDraft] = useState<string | null>(null);

  function startEditing() {
    if (onNavigate && path !== null) {
      setDraft(path);
    }
  }

  function finish(commit: boolean) {
    const typed = draft?.trim();
    setDraft(null);
    if (commit && typed && typed !== path && onNavigate) {
      onNavigate(typed);
    }
  }

  if (draft !== null) {
    return (
      <div className={styles.bar} data-editing="true">
        <Icon name={icon} size={14} className={styles.icon} />
        <input
          className={styles.input}
          value={draft}
          aria-label="Folder path"
          spellCheck={false}
          autoComplete="off"
          autoFocus
          onFocus={(event) => {
            event.target.select();
          }}
          onChange={(event) => {
            setDraft(event.target.value);
          }}
          onBlur={() => {
            finish(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              finish(true);
            } else if (event.key === "Escape") {
              event.preventDefault();
              finish(false);
            }
          }}
        />
      </div>
    );
  }

  const crumbs = path === null ? [] : breadcrumbs(path);
  return (
    <div className={styles.bar} title={path ?? undefined}>
      <Icon name={icon} size={14} className={styles.icon} />
      {crumbs.length === 0 ? (
        <span className={styles.place}>{place}</span>
      ) : (
        <nav className={styles.crumbs} aria-label="Folder path">
          {crumbs.map((crumb, index) => (
            <span key={crumb.path} className={styles.step}>
              {index > 0 ? <span className={styles.separator}>›</span> : null}
              <button
                type="button"
                className={styles.crumb}
                aria-current={
                  index === crumbs.length - 1 ? "location" : undefined
                }
                disabled={onNavigate === null}
                onClick={() => {
                  onNavigate?.(crumb.path);
                }}
              >
                {crumb.label}
              </button>
            </span>
          ))}
        </nav>
      )}
      <button
        type="button"
        className={styles.edit}
        aria-label="Edit folder path"
        disabled={onNavigate === null || path === null}
        onClick={startEditing}
      />
    </div>
  );
}
