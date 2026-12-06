import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { Icon, type IconName } from "../../components/Icon";
import type { SavedServer } from "../../lib/api";
import styles from "./ConnectPalette.module.css";

interface ConnectPaletteProps {
  servers: readonly SavedServer[];
  connecting: boolean;
  error: string | null;
  onConnect: (server: SavedServer) => void;
  onEdit: (server: SavedServer) => void;
  onDelete: (server: SavedServer) => void;
  onNew: () => void;
  onQuick: (host: string) => void;
  onClose: () => void;
}

type Item =
  | { kind: "server"; server: SavedServer }
  | {
      kind: "action";
      title: string;
      description: string;
      icon: IconName;
      run: () => void;
    };

function looksLikeHost(text: string): boolean {
  return (
    /^[^\s/@]+$/.test(text) && (text.includes(".") || text === "localhost")
  );
}

export function ConnectPalette({
  servers,
  connecting,
  error,
  onConnect,
  onEdit,
  onDelete,
  onNew,
  onQuick,
  onClose,
}: ConnectPaletteProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState(0);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
  }, []);

  const needle = query.trim().toLowerCase();
  const matches = useMemo(
    () =>
      servers
        .filter((server) =>
          [server.name, server.host, server.user].some((text) =>
            text.toLowerCase().includes(needle),
          ),
        )
        .sort((a, b) => {
          if (a.group === b.group) {
            return 0;
          }
          if (a.group === "" || b.group === "") {
            return a.group === "" ? -1 : 1;
          }
          return a.group.localeCompare(b.group);
        }),
    [servers, needle],
  );
  const actions: Item[] = [];
  if (needle !== "" && looksLikeHost(needle)) {
    actions.push({
      kind: "action",
      title: `Connect to ${needle}`,
      description: "Connect once without saving",
      icon: "bolt",
      run: () => {
        onQuick(needle);
      },
    });
  }
  actions.push(
    {
      kind: "action",
      title: "New server",
      description: "Save a server with its login",
      icon: "plus",
      run: onNew,
    },
    {
      kind: "action",
      title: "Quick connect",
      description: "Connect once without saving",
      icon: "bolt",
      run: () => {
        onQuick("");
      },
    },
  );
  const items: Item[] = [
    ...matches.map((server): Item => ({ kind: "server", server })),
    ...actions,
  ];
  const active = Math.min(chosen, items.length - 1);
  const current = items[active];

  function activate(item: Item | undefined) {
    if (!item || connecting) {
      return;
    }
    if (item.kind === "server") {
      onConnect(item.server);
    } else {
      item.run();
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setChosen((active + 1) % items.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setChosen((active - 1 + items.length) % items.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      activate(current);
    } else if (
      event.key.toLowerCase() === "e" &&
      event.ctrlKey &&
      current?.kind === "server"
    ) {
      event.preventDefault();
      onEdit(current.server);
    } else if (
      event.key === "Delete" &&
      query === "" &&
      current?.kind === "server"
    ) {
      event.preventDefault();
      onDelete(current.server);
    }
  }

  function row(item: Item, index: number) {
    const selected = index === active;
    if (item.kind === "server") {
      const { server } = item;
      return (
        <li key={server.id}>
          <button
            type="button"
            className={styles.item}
            data-active={selected}
            onMouseMove={() => {
              setChosen(index);
            }}
            onClick={() => {
              activate(item);
            }}
          >
            <span className={styles.icon}>
              <Icon name="server" size={18} />
            </span>
            <span className={styles.text}>
              <span className={styles.title}>{server.name}</span>
              <span className={styles.description}>
                {server.user}@{server.host}, port {server.port}
              </span>
            </span>
            {server.encryption === "plain" ? (
              <span className={styles.badge}>
                <Icon name="warning" size={13} />
                Plain FTP
              </span>
            ) : null}
          </button>
        </li>
      );
    }
    return (
      <li key={item.title}>
        <button
          type="button"
          className={styles.item}
          data-active={selected}
          onMouseMove={() => {
            setChosen(index);
          }}
          onClick={() => {
            activate(item);
          }}
        >
          <span className={styles.icon}>
            <Icon name={item.icon} size={18} />
          </span>
          <span className={styles.text}>
            <span className={styles.title}>{item.title}</span>
            <span className={styles.description}>{item.description}</span>
          </span>
        </button>
      </li>
    );
  }

  return (
    <dialog
      ref={dialogRef}
      className={styles.palette}
      aria-label="Connect to a server"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className={styles.search}>
        <Icon name="search" size={18} />
        <input
          autoFocus
          value={query}
          placeholder="Search servers, or type a host to connect"
          aria-label="Search servers"
          spellCheck={false}
          onChange={(event) => {
            setQuery(event.target.value);
            setChosen(0);
          }}
          onKeyDown={onKeyDown}
        />
      </div>
      <div className={styles.list} role="listbox">
        {matches.length > 0 ? (
          <>
            {matches.map((server, index) => {
              const previous = matches[index - 1];
              const first = index === 0 || previous?.group !== server.group;
              return (
                <Fragment key={server.id}>
                  {first ? (
                    <div className={styles.heading}>
                      {server.group === "" ? "Saved servers" : server.group}
                    </div>
                  ) : null}
                  <ul>{row({ kind: "server", server }, index)}</ul>
                </Fragment>
              );
            })}
          </>
        ) : null}
        <div className={styles.heading}>Actions</div>
        <ul>
          {actions.map((item, index) => row(item, matches.length + index))}
        </ul>
        {connecting ? <p className={styles.status}>Connecting…</p> : null}
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
      </div>
      <div className={styles.hints}>
        <span>
          <kbd>↑</kbd>
          <kbd>↓</kbd> Navigate
        </span>
        <span>
          <kbd>Enter</kbd> Connect
        </span>
        <span>
          <kbd>Ctrl E</kbd> Edit
        </span>
        <span>
          <kbd>Del</kbd> Delete
        </span>
        <span className={styles.close}>
          <kbd>Esc</kbd> Close
        </span>
      </div>
    </dialog>
  );
}
