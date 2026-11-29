import { describe, expect, it } from "vitest";
import { activePlace } from "./activePlace";
import type { Place } from "./api";

const places: Place[] = [
  { name: "This PC", path: "This PC", kind: "thispc", freeBytes: null },
  { name: "Home", path: "C:\\Users\\Neo", kind: "home", freeBytes: null },
  {
    name: "Downloads",
    path: "C:\\Users\\Neo\\Downloads",
    kind: "downloads",
    freeBytes: null,
  },
  { name: "C:", path: "C:\\", kind: "drive", freeBytes: null },
  { name: "D:", path: "D:\\", kind: "drive", freeBytes: null },
];

describe("activePlace", () => {
  it("picks the most specific shortcut holding the folder", () => {
    expect(activePlace(places, "C:\\Users\\Neo\\Downloads\\site")?.name).toBe(
      "Downloads",
    );
    expect(activePlace(places, "C:\\Users\\Neo\\Music")?.name).toBe("Home");
    expect(activePlace(places, "C:\\Windows")?.name).toBe("C:");
  });

  it("matches the folder itself, ignoring case and slashes", () => {
    expect(activePlace(places, "c:/users/neo/downloads/")?.name).toBe(
      "Downloads",
    );
    expect(activePlace(places, "D:\\")?.name).toBe("D:");
  });

  it("does not mistake a longer name for a parent", () => {
    expect(activePlace(places, "C:\\Users\\NeoTwo")?.name).toBe("C:");
  });

  it("marks This PC only for the drives view", () => {
    expect(activePlace(places, "This PC")?.name).toBe("This PC");
  });

  it("has no match without a folder", () => {
    expect(activePlace(places, null)).toBeNull();
    expect(activePlace(places, "E:\\")).toBeNull();
  });
});
