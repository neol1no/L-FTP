/** The L-FTP block mark: an L-shaped solid in three tones on a dark tile. */
const FACES = [
  {
    points: "509.45,507.57 754.70,649.17 616.75,728.83 371.49,587.23",
    face: "top",
  },
  {
    points: "509.45,507.57 371.49,587.23 371.49,274.52 509.45,194.88",
    face: "right",
  },
  {
    points: "407.25,135.88 509.45,194.88 371.49,274.52 269.30,215.52",
    face: "top",
  },
  {
    points:
      "269.30,687.52 616.75,888.12 616.75,728.83 371.49,587.23 371.49,274.52 269.30,215.52",
    face: "left",
  },
  {
    points: "754.70,808.48 616.75,888.12 616.75,728.83 754.70,649.17",
    face: "right",
  },
] as const;

export function AppMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 1024 1024" aria-hidden="true">
      <rect width="1024" height="1024" rx="205" fill="var(--mark-tile)" />
      {FACES.map(({ points, face }) => (
        <polygon key={points} points={points} fill={`var(--mark-${face})`} />
      ))}
    </svg>
  );
}
