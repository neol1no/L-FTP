import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Icon } from "../../components/Icon";
import { IconButton } from "../../components/IconButton/IconButton";
import type { ConsoleLine } from "../../lib/api";
import { formatLog } from "../../lib/consoleLog";
import { formatSpeed } from "../../lib/formatTransfer";
import {
  countByFilter,
  totalSpeed,
  transferPercent,
} from "../../lib/transfers";
import { ConsolePanel } from "./ConsolePanel";
import styles from "./Dock.module.css";
import { TransfersPanel } from "./TransfersPanel";
import type { TransfersApi } from "./useTransfers";

const DEFAULT_HEIGHT = 240;
const MIN_HEIGHT = 120;
const MAX_HEIGHT = 520;
const KEYBOARD_STEP = 16;

export type DockTab = "console" | "transfers";

export interface ConsoleView {
  lines: readonly ConsoleLine[];
  prompt: string;
  history: readonly string[];
  unavailableReason: string | null;
  onSubmit: (command: string) => void;
  onClear: () => void;
}

export interface TabRequest {
  tab: DockTab;
  id: number;
}

interface DockProps {
  transfers: TransfersApi;
  console: ConsoleView;
  /** Opens a tab from outside, such as the transfers button in the sidebar. */
  tabRequest: TabRequest | null;
}

function clampHeight(height: number): number {
  return Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, height));
}

export function Dock({
  transfers,
  console: consoleView,
  tabRequest,
}: DockProps) {
  const [tab, setTab] = useState<DockTab>("console");
  const [height, setHeight] = useState(DEFAULT_HEIGHT);
  const [collapsed, setCollapsed] = useState(false);
  const [resizing, setResizing] = useState(false);
  const [showTimes, setShowTimes] = useState(false);
  const drag = useRef<{ startY: number; startHeight: number } | null>(null);

  const [handledRequest, setHandledRequest] = useState<number | null>(null);
  if (tabRequest && tabRequest.id !== handledRequest) {
    setHandledRequest(tabRequest.id);
    setTab(tabRequest.tab);
    setCollapsed(false);
  }

  const running = transfers.transfers.filter(
    (transfer) => transfer.status === "active",
  );
  const activeCount = countByFilter(transfers.transfers).active;
  const anyPaused = transfers.transfers.some(
    (transfer) => transfer.status === "paused",
  );
  const leading = running[0];
  const leadingPercent = leading ? transferPercent(leading) : 0;

  function onResizeStart(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { startY: event.clientY, startHeight: height };
    setResizing(true);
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

  return (
    <div
      className={styles.frame}
      style={{ height: collapsed ? "var(--size-dock-tab-bar)" : height }}
      data-resizing={resizing}
    >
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
            setResizing(false);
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
            Console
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
            <span className={styles.count}>{activeCount}</span>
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
            <>
              <button
                type="button"
                className={styles.action}
                aria-pressed={showTimes}
                onClick={() => {
                  setShowTimes(!showTimes);
                }}
              >
                Times
              </button>
              <button
                type="button"
                className={styles.action}
                onClick={() => {
                  void navigator.clipboard.writeText(
                    formatLog(consoleView.lines),
                  );
                }}
              >
                Copy
              </button>
              <button
                type="button"
                className={styles.action}
                onClick={consoleView.onClear}
              >
                Clear
              </button>
            </>
          ) : (
            <>
              <span className={styles.speed}>
                {formatSpeed(totalSpeed(transfers.transfers))}
              </span>
              <button
                type="button"
                className={styles.action}
                onClick={anyPaused ? transfers.resumeAll : transfers.pauseAll}
                disabled={activeCount === 0}
              >
                {anyPaused ? "Resume all" : "Pause all"}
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
        <div className={styles.body} inert={collapsed}>
          {tab === "console" ? (
            <ConsolePanel
              lines={consoleView.lines}
              prompt={consoleView.prompt}
              history={consoleView.history}
              unavailableReason={consoleView.unavailableReason}
              onSubmit={consoleView.onSubmit}
              showTimes={showTimes}
            />
          ) : (
            <TransfersPanel transfers={transfers} />
          )}
        </div>
      </div>
    </div>
  );
}
