import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon, type IconName } from "../Icon";
import styles from "./ContextMenu.module.css";

export type MenuItem =
  | {
      kind: "item";
      label: string;
      onSelect: () => void;
      disabled?: boolean;
      destructive?: boolean;
      icon?: IconName;
      shortcut?: string;
    }
  | { kind: "separator" };

interface ContextMenuProps {
  x: number;
  y: number;
  items: readonly MenuItem[];
  onClose: () => void;
}

const VIEWPORT_MARGIN = 8;

export function ContextMenu({ x, y, items, onClose }: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: x, top: y });

  // Keep the menu on screen by measuring it before it is painted.
  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu) {
      return;
    }
    const { width, height } = menu.getBoundingClientRect();
    setPosition({
      left: Math.max(
        VIEWPORT_MARGIN,
        Math.min(x, window.innerWidth - width - VIEWPORT_MARGIN),
      ),
      top: Math.max(
        VIEWPORT_MARGIN,
        Math.min(y, window.innerHeight - height - VIEWPORT_MARGIN),
      ),
    });
  }, [x, y]);

  useEffect(() => {
    menuRef.current
      ?.querySelector<HTMLButtonElement>("button:not(:disabled)")
      ?.focus();
    function closeOnOutsidePress(event: PointerEvent) {
      if (!menuRef.current?.contains(event.target as Node)) {
        onClose();
      }
    }
    document.addEventListener("pointerdown", closeOnOutsidePress, true);
    window.addEventListener("blur", onClose);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePress, true);
      window.removeEventListener("blur", onClose);
    };
  }, [onClose]);

  function moveFocus(step: number) {
    const buttons = [
      ...(menuRef.current?.querySelectorAll<HTMLButtonElement>(
        "button:not(:disabled)",
      ) ?? []),
    ];
    const current = buttons.indexOf(
      document.activeElement as HTMLButtonElement,
    );
    const next = (current + step + buttons.length) % buttons.length;
    buttons[next]?.focus();
  }

  return (
    <div
      ref={menuRef}
      role="menu"
      className={styles.menu}
      style={position}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          onClose();
        } else if (event.key === "ArrowDown") {
          event.preventDefault();
          moveFocus(1);
        } else if (event.key === "ArrowUp") {
          event.preventDefault();
          moveFocus(-1);
        }
      }}
      onContextMenu={(event) => {
        event.preventDefault();
      }}
    >
      {items.map((item, index) =>
        item.kind === "separator" ? (
          <div key={index} role="separator" className={styles.separator} />
        ) : (
          <button
            key={item.label}
            type="button"
            role="menuitem"
            className={styles.item}
            data-destructive={item.destructive}
            disabled={item.disabled}
            onClick={() => {
              onClose();
              item.onSelect();
            }}
          >
            <span className={styles.icon}>
              {item.icon ? <Icon name={item.icon} size={15} /> : null}
            </span>
            <span className={styles.label}>{item.label}</span>
            {item.shortcut ? (
              <span className={styles.shortcut}>{item.shortcut}</span>
            ) : null}
          </button>
        ),
      )}
    </div>
  );
}
