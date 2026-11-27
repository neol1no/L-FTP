import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Icon } from "../../components/Icon";
import { IconButton } from "../../components/IconButton/IconButton";
import {
  transferPercent,
  type ConsoleLine,
  type TransferItem,
} from "../../lib/dock";
import { formatSpeed } from "../../lib/formatTransfer";
import { ConsolePanel } from "./ConsolePanel";
import styles from "./Dock.module.css";
import { TransfersPanel } from "./TransfersPanel";

const DEFAULT_HEIGHT = 240;
const MIN_HEIGHT = 120;
const MAX_HEIGHT = 520;
const KEYBOARD_STEP = 16;

type DockTab = "console" | "transfers";

interface DockProps {
  transfers: readonly TransferItem[];
  initialLines: readonly ConsoleLine[];
  prompt: string;
  bytesPerSecond: number;
}

function clampHeight(height: number): number {
  return Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, height));
}

export function Dock({
  transfers,
  initialLines,
  prompt,
  bytesPerSecond,
}: DockProps) {
  const [tab, setTab] = useState<DockTab>("console");
  const [lines, setLines] = useState<readonly ConsoleLine[]>(initialLines);
  const [height, setHeight] = useState(DEFAULT_HEIGHT);
  const [collapsed, setCollapsed] = useState(false);
  const drag = useRef<{ startY: number; startHeight: number } | null>(null);

  const activeTransfers = transfers.filter(
    (transfer) => transfer.status === "active",
  );
  const leading = activeTransfers[0];
  const leadingPercent = leading ? transferPercent(leading) : 0;

  function onResizeStart(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { startY: event.clientY, startHeight: height };
  }

  function onResizeMove(event: PointerEvent<HTMLDivElement>) {
    if (drag.current) {
      const { startY, startHeight } = drag.current;
      setHeight(clampHeight(startHeight + startY - event.clientY));
    }
  }

  function onResizeKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowUp") {
      setHeight(clampHeight(height + KEYBOARD_STEP));
    } else if (event.key === "ArrowDown") {
      setHeight(clampHeight(height - KEYBOARD_STEP));
    }
  }

  function runCommand(command: string) {
    setLines([
      ...lines,
      { text: `${prompt} › ${command}`, tone: "command" },
      { text: "Commands are not connected yet.", tone: "warning" },
    ]);
  }

  return (
    <div className={styles.frame} style={collapsed ? undefined : { height }}>
      {collapsed ? null : (
        <div
          className={styles.resizeHandle}
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize panel"
          aria-valuemin={MIN_HEIGHT}
          aria-valuemax={MAX_HEIGHT}
          aria-valuenow={height}
          tabIndex={0}
          onPointerDown={onResizeStart}
          onPointerMove={onResizeMove}
          onPointerUp={() => {
            drag.current = null;
          }}
          onKeyDown={onResizeKey}
        />
      )}
      <div className={styles.dock} data-collapsed={collapsed}>
        <div className={styles.tabBar}>
          <button
            type="button"
            className={styles.tab}
            aria-pressed={tab === "console"}
            onClick={() => {
              setTab("console");
              setCollapsed(false);
            }}
          >
            <Icon name="terminal" size={14} />
            FTP console
          </button>
          <button
            type="button"
            className={styles.tab}
            aria-pressed={tab === "transfers"}
            onClick={() => {
              setTab("transfers");
              setCollapsed(false);
            }}
          >
            Transfers
            <span className={styles.count}>{activeTransfers.length}</span>
          </button>
          <div className={styles.spacer} />
          {tab === "console" && leading ? (
            <div className={styles.summary}>
              <span>
                {leading.direction === "upload" ? "Uploading" : "Downloading"}{" "}
                {leading.name}
              </span>
              <span className={styles.summaryTrack}>
                <span
                  className={styles.summaryFill}
                  style={{ width: `${String(leadingPercent)}%` }}
                />
              </span>
              <span>{leadingPercent}%</span>
            </div>
          ) : null}
          {tab === "console" ? (
            <button
              type="button"
              className={styles.action}
              onClick={() => {
                setLines([]);
              }}
            >
              Clear
            </button>
          ) : (
            <>
              <span className={styles.speed}>
                {formatSpeed(bytesPerSecond)}
              </span>
              <button type="button" className={styles.action}>
                Pause all
              </button>
            </>
          )}
          <IconButton
            icon={collapsed ? "chevron-up" : "chevron-down"}
            label={collapsed ? "Expand panel" : "Collapse panel"}
            onClick={() => {
              setCollapsed(!collapsed);
            }}
          />
        </div>
        {collapsed ? null : tab === "console" ? (
          <ConsolePanel lines={lines} prompt={prompt} onSubmit={runCommand} />
        ) : (
          <TransfersPanel transfers={transfers} />
        )}
      </div>
    </div>
  );
}
