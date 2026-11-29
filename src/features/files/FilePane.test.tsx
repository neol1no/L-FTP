import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { DirectoryState } from "../../lib/directoryState";
import type { FileEntry } from "../../lib/fileEntry";
import { FilePane } from "./FilePane";

beforeAll(() => {
  // React reads this flag to allow state updates inside act().
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

let root: Root | null = null;
let container: HTMLElement | null = null;

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  container?.remove();
  root = null;
  container = null;
});

function stateWith(count: number): DirectoryState {
  const entries: FileEntry[] = Array.from({ length: count }, (_, index) => ({
    name: `file-${String(index).padStart(5, "0")}.txt`,
    isDirectory: false,
    size: index,
    modified: null,
  }));
  return {
    location: { path: "/big", parent: "/", entries, skipped: 0 },
    status: "ready",
    error: null,
    history: [],
    forward: [],
  };
}

function render(count: number) {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  const none = () => undefined;
  act(() => {
    root?.render(
      <FilePane
        paneId="test"
        label="Test files"
        placeIcon="server"
        place="Test"
        state={stateWith(count)}
        transferVerb="Download"
        latencyMs={null}
        actions={null}
        dropHighlight={false}
        confirmDelete
        onOpen={none}
        onRefresh={none}
        onUp={null}
        onTransfer={none}
        onFolderChange={none}
        onDragStart={none}
        consumeDragClick={() => false}
      />,
    );
  });
  return container;
}

describe("FilePane with a large folder", () => {
  it("renders only a window of 10,000 rows", () => {
    const view = render(10_000);
    const rows = view.querySelectorAll('[role="option"]');
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThan(60);
    expect(rows[0]?.getAttribute("aria-setsize")).toBe("10000");
  });

  it("reports the full count in the footer", () => {
    const view = render(10_000);
    expect(view.textContent).toContain("10000 items");
  });

  it("renders every row of a small folder", () => {
    const view = render(5);
    expect(view.querySelectorAll('[role="option"]')).toHaveLength(5);
  });
});

describe("FilePane list spacers", () => {
  it("marks both spacers so the scroll range cannot shrink", () => {
    const view = render(10_000);
    const spacers = view.querySelectorAll(
      '[aria-hidden="true"][class*="spacer"]',
    );
    expect(spacers).toHaveLength(2);
  });
});
