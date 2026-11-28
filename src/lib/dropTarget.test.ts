import { describe, expect, it } from "vitest";
import { describeDestination, dropTargetAt } from "./dropTarget";

function pageWith(markup: string) {
  document.body.innerHTML = markup;
  const target = document.getElementById("hit");
  return { elementFromPoint: () => target };
}

describe("dropTargetAt", () => {
  it("finds the pane under the pointer", () => {
    const root = pageWith(
      '<section data-pane-id="local"><div id="hit"></div></section>',
    );
    expect(dropTargetAt(0, 0, root)).toEqual({ paneId: "local", folder: null });
  });

  it("reports the folder row the pointer is over", () => {
    const root = pageWith(
      '<section data-pane-id="s1"><button data-drop-folder="/site"><span id="hit"></span></button></section>',
    );
    expect(dropTargetAt(0, 0, root)).toEqual({
      paneId: "s1",
      folder: "/site",
    });
  });

  it("ignores places outside a pane and the empty server pane", () => {
    expect(dropTargetAt(0, 0, pageWith('<div id="hit"></div>'))).toBeNull();
    const empty = pageWith(
      '<section data-pane-id="none"><div id="hit"></div></section>',
    );
    expect(dropTargetAt(0, 0, empty)).toBeNull();
  });
});

describe("describeDestination", () => {
  it("names the folder a drop would land in", () => {
    expect(
      describeDestination("local", { paneId: "s1", folder: "/pub/docs" }),
    ).toBe("Upload to docs");
    expect(describeDestination("s1", { paneId: "local", folder: null })).toBe(
      "Download to this folder",
    );
  });

  it("points at Explorer for a remote drag outside the window", () => {
    expect(describeDestination("s1", null, true)).toContain("Explorer");
    expect(describeDestination("local", null, true)).toBeNull();
  });

  it("says nothing over the pane the drag came from or over nothing", () => {
    expect(
      describeDestination("s1", { paneId: "s1", folder: null }),
    ).toBeNull();
    expect(describeDestination("s1", null)).toBeNull();
  });
});
