import { describe, expect, it } from "vitest";
import {
  applyAppearance,
  cacheAppearance,
  DEFAULT_APPEARANCE,
  readCachedAppearance,
  resolveTheme,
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

describe("resolveTheme", () => {
  it("follows the system only for the system setting", () => {
    expect(resolveTheme("system", true)).toBe("light");
    expect(resolveTheme("system", false)).toBe("dark");
    expect(resolveTheme("dark", true)).toBe("dark");
    expect(resolveTheme("midnight", true)).toBe("midnight");
    expect(resolveTheme("light", false)).toBe("light");
  });
});

describe("applyAppearance", () => {
  it("sets the theme and accent on the root element", () => {
    const root = document.createElement("html");
    applyAppearance(root, { theme: "system", accent: "green" }, true);
    expect(root.dataset.theme).toBe("light");
    expect(root.dataset.accent).toBe("green");
  });
});

describe("the appearance cache", () => {
  it("round-trips what was saved", () => {
    const storage = memoryStorage();
    cacheAppearance(storage, { theme: "midnight", accent: "orange" });
    expect(readCachedAppearance(storage)).toEqual({
      theme: "midnight",
      accent: "orange",
    });
  });

  it("falls back to the defaults for missing or bad data", () => {
    expect(readCachedAppearance(memoryStorage())).toEqual(DEFAULT_APPEARANCE);
    expect(
      readCachedAppearance(memoryStorage({ "lftp.appearance": "{nope" })),
    ).toEqual(DEFAULT_APPEARANCE);
    expect(
      readCachedAppearance(
        memoryStorage({
          "lftp.appearance": JSON.stringify({ theme: "neon", accent: 3 }),
        }),
      ),
    ).toEqual(DEFAULT_APPEARANCE);
  });

  it("does not fail when the store refuses writes", () => {
    const blocked = {
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(() => {
      cacheAppearance(blocked, DEFAULT_APPEARANCE);
    }).not.toThrow();
  });
});
