import { describe, expect, it } from "vitest";
import {
  BUILT_IN_THEMES,
  buildPalette,
  findTheme,
  forLightMode,
  parseThemeJson,
  readableOn,
  uniqueThemeId,
} from "./themes";

describe("findTheme", () => {
  it("finds built-in and custom themes and falls back to the default", () => {
    const custom = [{ id: "sunset", name: "Sunset", accent: "#ff7a59" }];
    expect(findTheme("moss", custom).name).toBe("Moss");
    expect(findTheme("sunset", custom).accent).toBe("#ff7a59");
    expect(findTheme("gone", custom).id).toBe("lftp");
  });
});

describe("readableOn", () => {
  it("puts dark text on light accents and white text on dark ones", () => {
    expect(readableOn("#c4c4ce")).toBe("#111114");
    expect(readableOn("#7a5cff")).toBe("#ffffff");
  });
});

describe("forLightMode", () => {
  it("leaves a dark enough accent alone and darkens a pale one", () => {
    expect(forLightMode("#3d8bff")).toBe("#3d8bff");
    expect(forLightMode("#c4c4ce")).not.toBe("#c4c4ce");
  });
});

describe("buildPalette", () => {
  it("makes a dark and a light palette for every built-in theme", () => {
    for (const theme of BUILT_IN_THEMES) {
      const dark = buildPalette(theme.accent, "dark");
      const light = buildPalette(theme.accent, "light");
      expect(dark["--color-panel"]).not.toBe(light["--color-panel"]);
      expect(dark["--color-text"]).not.toBe(light["--color-text"]);
    }
  });
});

describe("parseThemeJson", () => {
  it("reads a name and an accent", () => {
    expect(parseThemeJson('{"name":" Sunset ","accent":"#FF7A59"}')).toEqual({
      theme: { id: "", name: "Sunset", accent: "#ff7a59" },
    });
  });

  it("explains what is wrong", () => {
    expect(parseThemeJson("nope")).toHaveProperty("message");
    expect(parseThemeJson("[]")).toHaveProperty("message");
    expect(parseThemeJson('{"name":"","accent":"#ffffff"}')).toHaveProperty(
      "message",
    );
    expect(parseThemeJson('{"name":"A","accent":"red"}')).toHaveProperty(
      "message",
    );
  });
});

describe("uniqueThemeId", () => {
  it("makes a safe id and avoids ones already used", () => {
    expect(uniqueThemeId("My Theme!", [])).toBe("my-theme");
    expect(uniqueThemeId("My Theme!", ["my-theme"])).toBe("my-theme-2");
    expect(uniqueThemeId("???", [])).toBe("theme");
  });
});
