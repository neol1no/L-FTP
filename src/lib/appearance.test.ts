import { describe, expect, it } from "vitest";
import {
  applyAppearance,
  cacheAppearance,
  DEFAULT_APPEARANCE,
  readCachedAppearance,
} from "./appearance";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}

describe("applyAppearance", () => {
  it("follows the system only for the system mode", () => {
    const root = document.createElement("html");
    const appearance = { mode: "system", themeId: "moss", accent: "#3fae6a" };
    applyAppearance(root, { ...appearance, mode: "system" }, true);
    expect(root.dataset.mode).toBe("light");
    applyAppearance(root, { ...appearance, mode: "system" }, false);
    expect(root.dataset.mode).toBe("dark");
    applyAppearance(root, { ...appearance, mode: "dark" }, true);
    expect(root.dataset.mode).toBe("dark");
  });

  it("writes the accent into the colors the page uses", () => {
    const root = document.createElement("html");
    applyAppearance(
      root,
      { mode: "dark", themeId: "tide", accent: "#3d8bff" },
      false,
    );
    expect(root.style.getPropertyValue("--color-accent")).toBe("#3d8bff");
    expect(root.style.getPropertyValue("--color-background")).toContain(
      "#3d8bff",
    );
  });
});

describe("the appearance cache", () => {
  it("round-trips what was saved", () => {
    const storage = memoryStorage();
    const appearance = {
      mode: "light" as const,
      themeId: "copper",
      accent: "#e08a4f",
    };
    cacheAppearance(storage, appearance);
    expect(readCachedAppearance(storage)).toEqual(appearance);
  });

  it("falls back to the defaults for missing or bad data", () => {
    expect(readCachedAppearance(memoryStorage())).toEqual(DEFAULT_APPEARANCE);
    expect(
      readCachedAppearance(memoryStorage({ "lftp.appearance.v2": "{oops" })),
    ).toEqual(DEFAULT_APPEARANCE);
    expect(
      readCachedAppearance(
        memoryStorage({
          "lftp.appearance.v2": JSON.stringify({
            mode: "neon",
            themeId: "x",
            accent: "red",
          }),
        }),
      ),
    ).toEqual(DEFAULT_APPEARANCE);
  });

  it("copes with storage that throws", () => {
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readCachedAppearance(blocked)).toEqual(DEFAULT_APPEARANCE);
    expect(() => {
      cacheAppearance(blocked, DEFAULT_APPEARANCE);
    }).not.toThrow();
  });
});
