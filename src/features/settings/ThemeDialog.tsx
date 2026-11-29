import { useState } from "react";
import { Button } from "../../components/Button/Button";
import { Dialog } from "../../components/Dialog/Dialog";
import { Field } from "../../components/Field/Field";
import { isValidThemeName, parseThemeJson, type Theme } from "../../lib/themes";
import styles from "./ThemeDialog.module.css";

interface ThemeDialogProps {
  kind: "create" | "import";
  onSave: (theme: Omit<Theme, "id">) => void;
  onClose: () => void;
}

export function ThemeDialog({ kind, onSave, onClose }: ThemeDialogProps) {
  const [name, setName] = useState("");
  const [accent, setAccent] = useState("#7a5cff");
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  function submit() {
    if (kind === "create") {
      if (!isValidThemeName(name)) {
        setProblem("Give the theme a name of up to 30 characters.");
        return;
      }
      onSave({ name: name.trim(), accent });
      return;
    }
    const parsed = parseThemeJson(text);
    if ("message" in parsed) {
      setProblem(parsed.message);
      return;
    }
    onSave({ name: parsed.theme.name, accent: parsed.theme.accent });
  }

  async function readFile(file: File | undefined) {
    if (file) {
      setText(await file.text());
      setProblem(null);
    }
  }

  return (
    <Dialog
      title={kind === "create" ? "Create theme" : "Import theme"}
      onClose={onClose}
      width={440}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit}>
            {kind === "create" ? "Create" : "Import"}
          </Button>
        </>
      }
    >
      {kind === "create" ? (
        <div className={styles.form}>
          <Field
            label="Name"
            value={name}
            maxLength={30}
            autoFocus
            onChange={(event) => {
              setName(event.target.value);
              setProblem(null);
            }}
          />
          <label className={styles.color}>
            <span>Accent color</span>
            <input
              type="color"
              value={accent}
              onChange={(event) => {
                setAccent(event.target.value);
              }}
            />
          </label>
        </div>
      ) : (
        <div className={styles.form}>
          <p className={styles.hint}>
            Paste a theme, or choose a file. A theme is JSON with a name and an
            accent color, like{" "}
            <code>{`{"name": "Sunset", "accent": "#ff7a59"}`}</code>.
          </p>
          <textarea
            className={styles.text}
            value={text}
            rows={5}
            spellCheck={false}
            aria-label="Theme JSON"
            onChange={(event) => {
              setText(event.target.value);
              setProblem(null);
            }}
          />
          <input
            type="file"
            accept="application/json,.json"
            aria-label="Choose a theme file"
            onChange={(event) => void readFile(event.target.files?.[0])}
          />
        </div>
      )}
      {problem ? (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      ) : null}
    </Dialog>
  );
}
