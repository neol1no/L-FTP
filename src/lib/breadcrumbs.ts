export interface Crumb {
  label: string;
  /** The path that clicking this crumb opens. */
  path: string;
}

const DRIVE = /^[A-Za-z]:[\\/]?/;

/** The label and path of each step from the top of a path down to its folder. */
export function breadcrumbs(path: string): Crumb[] {
  if (path === "") {
    return [];
  }
  if (path.startsWith("\\\\")) {
    return uncCrumbs(path);
  }
  const drive = DRIVE.exec(path);
  if (drive) {
    const letter = path.slice(0, 2);
    const rest = path
      .slice(drive[0].length)
      .split(/[\\/]+/)
      .filter(Boolean);
    return [
      { label: letter, path: `${letter}\\` },
      ...steps(rest, `${letter}\\`, "\\"),
    ];
  }
  if (path.startsWith("/")) {
    const rest = path.split("/").filter(Boolean);
    return [{ label: "/", path: "/" }, ...steps(rest, "/", "/")];
  }
  return [{ label: path, path }];
}

function steps(names: string[], root: string, separator: string): Crumb[] {
  let current = root;
  return names.map((name) => {
    current = current.endsWith(separator)
      ? `${current}${name}`
      : `${current}${separator}${name}`;
    return { label: name, path: current };
  });
}

function uncCrumbs(path: string): Crumb[] {
  const parts = path.slice(2).split("\\").filter(Boolean);
  const [server, share, ...rest] = parts;
  if (server === undefined) {
    return [{ label: path, path }];
  }
  const top = share === undefined ? `\\\\${server}` : `\\\\${server}\\${share}`;
  return [{ label: top, path: top }, ...steps(rest, top, "\\")];
}
