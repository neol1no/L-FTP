export type FileKind = "html" | "css" | "script" | "image" | "video" | "other";

export interface FileBadge {
  kind: FileKind;
  label: string;
}

const KIND_BY_EXTENSION: Record<string, FileKind> = {
  html: "html",
  htm: "html",
  css: "css",
  js: "script",
  mjs: "script",
  cjs: "script",
  ts: "script",
  tsx: "script",
  jsx: "script",
  json: "script",
  png: "image",
  jpg: "image",
  jpeg: "image",
  gif: "image",
  webp: "image",
  svg: "image",
  ico: "image",
  bmp: "image",
  mp4: "video",
  mov: "video",
  mkv: "video",
  webm: "video",
  avi: "video",
};

const MAX_LABEL_LENGTH = 4;

/** Dotfiles and names without an extension are shown as plain text. */
export function fileBadge(name: string): FileBadge {
  const dot = name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1) {
    return { kind: "other", label: "TXT" };
  }
  const extension = name.slice(dot + 1).toLowerCase();
  return {
    kind: KIND_BY_EXTENSION[extension] ?? "other",
    label: extension.toUpperCase().slice(0, MAX_LABEL_LENGTH),
  };
}
