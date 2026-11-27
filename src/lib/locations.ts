import type { LocalDirectory, RemoteDirectory } from "./api";
import type { DirectoryLocation } from "./directoryState";
import { toFileEntry } from "./fileEntry";
import { parentOf } from "./remotePath";

export function fromRemote(directory: RemoteDirectory): DirectoryLocation {
  return {
    path: directory.path,
    parent: parentOf(directory.path),
    entries: directory.listing.entries.map(toFileEntry),
    skipped: directory.listing.skipped,
  };
}

export function fromLocal(directory: LocalDirectory): DirectoryLocation {
  return {
    path: directory.path,
    parent: directory.parent,
    entries: directory.listing.entries.map(toFileEntry),
    skipped: directory.listing.skipped,
  };
}
