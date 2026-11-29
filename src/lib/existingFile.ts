import type { ExistingFilePolicy, Resolution } from "./api";

const RESOLUTIONS: Record<Exclude<ExistingFilePolicy, "ask">, Resolution> = {
  overwrite: "overwrite",
  skip: "skip",
  keepBoth: "rename",
};

/** One answer for every conflict, or null when each should be asked about. */
export function resolutionsFor(
  policy: ExistingFilePolicy,
  conflictCount: number,
): Resolution[] | null {
  if (policy === "ask") {
    return null;
  }
  return Array.from({ length: conflictCount }, () => RESOLUTIONS[policy]);
}
