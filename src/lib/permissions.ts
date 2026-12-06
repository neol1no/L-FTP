export const CLASSES = ["Owner", "Group", "Others"] as const;
export const BITS = ["Read", "Write", "Execute"] as const;

/** The nine permission bits as a three digit octal text, such as 644. */
export function toOctal(bits: readonly boolean[]): string {
  return [0, 1, 2]
    .map((group) =>
      [0, 1, 2].reduce(
        (sum, bit) => sum + (bits[group * 3 + bit] ? 4 >> bit : 0),
        0,
      ),
    )
    .join("");
}

/** The nine bits for an octal text, or null when it is not three digits from 0 to 7. */
export function fromOctal(text: string): boolean[] | null {
  if (!/^[0-7]{3}$/.test(text)) {
    return null;
  }
  return Array.from(text, Number).flatMap((value) => {
    return [(value & 4) !== 0, (value & 2) !== 0, (value & 1) !== 0];
  });
}
