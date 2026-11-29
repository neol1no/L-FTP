import { describe, expect, it } from "vitest";
import { resolutionsFor } from "./existingFile";

describe("resolutionsFor", () => {
  it("leaves the questions to the user when asking", () => {
    expect(resolutionsFor("ask", 3)).toBeNull();
  });

  it("answers every conflict the same way", () => {
    expect(resolutionsFor("overwrite", 2)).toEqual(["overwrite", "overwrite"]);
    expect(resolutionsFor("skip", 1)).toEqual(["skip"]);
    expect(resolutionsFor("keepBoth", 3)).toEqual([
      "rename",
      "rename",
      "rename",
    ]);
  });
});
