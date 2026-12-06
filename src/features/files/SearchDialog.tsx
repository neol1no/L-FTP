import { useState, type SubmitEvent } from "react";
import { Button } from "../../components/Button/Button";
import { Dialog } from "../../components/Dialog/Dialog";
import { Field } from "../../components/Field/Field";
import type { SearchResult } from "../../lib/api";
import { formatBytes } from "../../lib/formatBytes";
import styles from "./SearchDialog.module.css";

interface SearchDialogProps {
  folder: string;
  onSearch: (pattern: string) => Promise<SearchResult>;
  /** Opens the folder that holds a result. */
  onOpenFolder: (folder: string) => void;
  onClose: () => void;
}

/** Looks for names in a folder and everything below it. */
export function SearchDialog({
  folder,
  onSearch,
  onOpenFolder,
  onClose,
}: SearchDialogProps) {
  const [pattern, setPattern] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pattern.trim() === "") {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setResult(await onSearch(pattern));
    } catch (failure) {
      setResult(null);
      setError(
        failure instanceof Error ? failure.message : "The search failed.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title="Search subfolders" onClose={onClose} width={560}>
      <form
        className={styles.form}
        onSubmit={(event) => {
          void submit(event);
        }}
      >
        <Field
          label={`Name in ${folder}`}
          value={pattern}
          placeholder="report, or *.log"
          onChange={(event) => {
            setPattern(event.target.value);
          }}
          autoFocus
        />
        <div className={styles.actions}>
          <Button onClick={onClose}>Close</Button>
          <Button
            type="submit"
            variant="primary"
            disabled={busy || pattern.trim() === ""}
          >
            {busy ? "Searching…" : "Search"}
          </Button>
        </div>
      </form>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      {result ? (
        <>
          <p className={styles.summary}>
            {result.hits.length === 0
              ? "Nothing found."
              : `${String(result.hits.length)} found.`}
            {result.truncated ? " The search stopped early." : ""}
          </p>
          <ul className={styles.results}>
            {result.hits.map((hit) => (
              <li key={`${hit.folder}/${hit.name}`}>
                <button
                  type="button"
                  className={styles.hit}
                  onClick={() => {
                    onOpenFolder(hit.folder);
                    onClose();
                  }}
                >
                  <span className={styles.name}>{hit.name}</span>
                  <span className={styles.where}>{hit.folder}</span>
                  <span className={styles.size}>
                    {hit.size === null ? "" : formatBytes(hit.size)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </Dialog>
  );
}
