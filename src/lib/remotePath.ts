/** The folder above a server path, or null at the root. */
export function parentOf(path: string): string | null {
  const trimmed = path.length > 1 ? path.replace(/\/+$/, "") : path;
  if (trimmed === "/" || trimmed === "") {
    return null;
  }
  const lastSlash = trimmed.lastIndexOf("/");
  return lastSlash <= 0 ? "/" : trimmed.slice(0, lastSlash);
}

/** Joins with the separator the folder already uses, so it works for server and Windows paths. */
export function joinPath(folder: string, name: string): string {
  const separator = folder.includes("\\") && !folder.includes("/") ? "\\" : "/";
  return folder.endsWith(separator)
    ? `${folder}${name}`
    : `${folder}${separator}${name}`;
}

/** The last segment of a server or Windows path, used in the path bar. */
export function baseName(path: string): string {
  if (path === "/" || path === "") {
    return "/";
  }
  const trimmed = path.replace(/[/\\]+$/, "");
  const lastSeparator = Math.max(
    trimmed.lastIndexOf("/"),
    trimmed.lastIndexOf("\\"),
  );
  return trimmed.slice(lastSeparator + 1) || trimmed;
}
