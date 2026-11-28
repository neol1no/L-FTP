export interface DropTarget {
  /** "local" or a session id, from the pane the pointer is over. */
  paneId: string;
  /** Set when the pointer is over a folder row, so the drop goes inside it. */
  folder: string | null;
}

export function dropTargetAt(
  x: number,
  y: number,
  root: Pick<Document, "elementFromPoint"> = document,
): DropTarget | null {
  const element = root.elementFromPoint(x, y);
  const pane = element?.closest<HTMLElement>("[data-pane-id]");
  const paneId = pane?.dataset.paneId;
  if (paneId === undefined || paneId === "none") {
    return null;
  }
  const folder = element?.closest<HTMLElement>("[data-drop-folder]");
  return { paneId, folder: folder?.dataset.dropFolder ?? null };
}

export function describeDestination(
  sourcePaneId: string,
  target: DropTarget | null,
  outsideWindow = false,
): string | null {
  if (outsideWindow && sourcePaneId !== "local") {
    return "Download to the Explorer window or Desktop here";
  }
  if (!target || target.paneId === sourcePaneId) {
    return null;
  }
  const verb = target.paneId === "local" ? "Download" : "Upload";
  const place = target.folder?.split("/").filter(Boolean).pop();
  return place ? `${verb} to ${place}` : `${verb} to this folder`;
}
