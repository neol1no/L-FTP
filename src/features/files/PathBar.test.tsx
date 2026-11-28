import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { PathBar } from "./PathBar";

beforeAll(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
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

function render(
  path: string | null,
  onNavigate: ((path: string) => void) | null,
) {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => {
    root?.render(
      <PathBar
        icon="computer"
        place="This computer"
        path={path}
        onNavigate={onNavigate}
      />,
    );
  });
  return container;
}

function type(input: HTMLInputElement, value: string) {
  // React ignores a plain `input.value = ...`, so use the native setter.
  const descriptor = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  );
  act(() => {
    // eslint-disable-next-line @typescript-eslint/unbound-method
    descriptor?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function press(target: Element, key: string) {
  act(() => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  });
}

describe("PathBar", () => {
  it("shows each folder as a step and opens the one clicked", () => {
    const navigate = vi.fn();
    const view = render("C:\\Users\\Neo", navigate);
    const labels = [...view.querySelectorAll("nav button")].map(
      (button) => button.textContent,
    );
    expect(labels).toEqual(["C:", "Users", "Neo"]);

    act(() => {
      (view.querySelectorAll("nav button")[1] as HTMLElement).click();
    });
    expect(navigate).toHaveBeenCalledWith("C:\\Users");
  });

  it("turns into a text field that opens a typed path on Enter", () => {
    const navigate = vi.fn();
    const view = render("/public_html", navigate);

    act(() => {
      (
        view.querySelector('[aria-label="Edit folder path"]') as HTMLElement
      ).click();
    });
    const input = view.querySelector("input") as HTMLInputElement;
    expect(input.value).toBe("/public_html");

    type(input, "  /public_html/blog  ");
    press(input, "Enter");

    expect(navigate).toHaveBeenCalledWith("/public_html/blog");
    expect(view.querySelector("input")).toBeNull();
  });

  it("leaves the path alone on Escape or when nothing changed", () => {
    const navigate = vi.fn();
    const view = render("/a", navigate);

    act(() => {
      (
        view.querySelector('[aria-label="Edit folder path"]') as HTMLElement
      ).click();
    });
    type(view.querySelector("input") as HTMLInputElement, "/elsewhere");
    press(view.querySelector("input") as HTMLInputElement, "Escape");
    expect(navigate).not.toHaveBeenCalled();

    act(() => {
      (
        view.querySelector('[aria-label="Edit folder path"]') as HTMLElement
      ).click();
    });
    press(view.querySelector("input") as HTMLInputElement, "Enter");
    expect(navigate).not.toHaveBeenCalled();
  });

  it("cannot be navigated or edited without a handler", () => {
    const view = render("/a", null);
    expect(
      (
        view.querySelector(
          '[aria-label="Edit folder path"]',
        ) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(
      (view.querySelector("nav button") as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("shows the place name before there is a folder", () => {
    const view = render(null, null);
    expect(view.textContent).toContain("This computer");
  });
});
