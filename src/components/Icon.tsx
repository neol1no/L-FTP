import type { ReactNode } from "react";

interface IconDefinition {
  viewBox: number;
  strokeWidth?: number;
  content: ReactNode;
}

const ICONS = {
  back: { viewBox: 16, content: <path d="M10 3.5 5.5 8l4.5 4.5" /> },
  up: { viewBox: 16, content: <path d="M3.5 7.5 8 3l4.5 4.5M8 3v10" /> },
  search: {
    viewBox: 16,
    content: (
      <>
        <circle cx="7" cy="7" r="4" />
        <path d="m10 10 3.5 3.5" />
      </>
    ),
  },
  "new-folder": {
    viewBox: 16,
    strokeWidth: 1.4,
    content: (
      <path d="M2 4.5a1 1 0 0 1 1-1h3l1.5 1.5H13a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1zM8 7v4M6 9h4" />
    ),
  },
  refresh: {
    viewBox: 16,
    content: <path d="M13 8a5 5 0 1 1-1.5-3.5M12 2v3H9" />,
  },
  plus: { viewBox: 16, content: <path d="M8 3v10M3 8h10" /> },
  terminal: { viewBox: 16, content: <path d="m3 4 4 4-4 4M8.5 12H13" /> },
  computer: {
    viewBox: 16,
    strokeWidth: 1.4,
    content: <path d="M3 4h10v7H3zM1.5 13h13" />,
  },
  server: {
    viewBox: 16,
    strokeWidth: 1.4,
    content: <path d="M3 3h10v4H3zM3 9h10v4H3zM5 5h1M5 11h1" />,
  },
  lock: {
    viewBox: 16,
    strokeWidth: 1.6,
    content: (
      <>
        <rect x="3" y="7" width="10" height="7" rx="1.5" />
        <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
      </>
    ),
  },
  pause: {
    viewBox: 16,
    strokeWidth: 1.7,
    content: <path d="M5.5 3.5v9M10.5 3.5v9" />,
  },
  play: { viewBox: 16, content: <path d="M5 3.5v9l7.5-4.5z" /> },
  settings: {
    viewBox: 16,
    content: (
      <>
        <circle cx="8" cy="8" r="2.2" />
        <path d="M8 1.8v1.9M8 12.3v1.9M1.8 8h1.9M12.3 8h1.9M3.6 3.6l1.3 1.3M11.1 11.1l1.3 1.3M12.4 3.6l-1.3 1.3M4.9 11.1l-1.3 1.3" />
      </>
    ),
  },
  sidebar: {
    viewBox: 16,
    content: <path d="M2.5 3.5h11v9h-11zM6.5 3.5v9" />,
  },
  home: { viewBox: 16, content: <path d="M2.5 8 8 3l5.5 5M4 7v6h8V7" /> },
  desktop: {
    viewBox: 16,
    content: <path d="M2 3.5h12v8H2zM6 14h4M8 11.5V14" />,
  },
  documents: {
    viewBox: 16,
    content: <path d="M4 2.5h5.5L12 5v8.5H4zM9.5 2.5V5H12" />,
  },
  pictures: {
    viewBox: 16,
    content: <path d="M2.5 3.5h11v9h-11zM2.5 10.5 6 7.5l3 2.5 2-1.5 2.5 2" />,
  },
  music: {
    viewBox: 16,
    content: (
      <path d="M6 11.5v-7l6-1.5v7M6 11.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0zM12 10a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0z" />
    ),
  },
  videos: {
    viewBox: 16,
    content: <path d="M2 4.5h8v7H2zM10 7l4-2v6l-4-2" />,
  },
  drive: {
    viewBox: 16,
    content: <path d="M2.5 9.5h11v3h-11zM2.5 9.5 4 4h8l1.5 5.5M11 11h.01" />,
  },
  "chevron-down": { viewBox: 16, content: <path d="m4 6 4 4 4-4" /> },
  "chevron-up": { viewBox: 16, content: <path d="m4 10 4-4 4 4" /> },
  warning: {
    viewBox: 16,
    strokeWidth: 1.6,
    content: <path d="M8 2.5 14 13H2zM8 6.5v3M8 11.2v.1" />,
  },
  "arrow-right": {
    viewBox: 16,
    strokeWidth: 1.8,
    content: <path d="M3 8h10M9 4l4 4-4 4" />,
  },
  upload: {
    viewBox: 16,
    strokeWidth: 1.7,
    content: <path d="M8 13V3M4 7l4-4 4 4" />,
  },
  download: {
    viewBox: 16,
    strokeWidth: 1.7,
    content: <path d="M8 3v10M4 9l4 4 4-4" />,
  },
  minimize: { viewBox: 12, strokeWidth: 1, content: <path d="M2 6h8" /> },
  maximize: {
    viewBox: 12,
    strokeWidth: 1,
    content: <rect x="2.5" y="2.5" width="7" height="7" />,
  },
  close: {
    viewBox: 12,
    strokeWidth: 1,
    content: <path d="m2.5 2.5 7 7m0-7-7 7" />,
  },
} as const satisfies Record<string, IconDefinition>;

export type IconName = keyof typeof ICONS;

interface IconProps {
  name: IconName;
  size?: number;
  className?: string;
}

export function Icon({ name, size, className }: IconProps) {
  const { viewBox, strokeWidth = 1.5, content }: IconDefinition = ICONS[name];
  const pixels = size ?? viewBox;
  return (
    <svg
      width={pixels}
      height={pixels}
      viewBox={`0 0 ${String(viewBox)} ${String(viewBox)}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      aria-hidden="true"
      className={className}
    >
      {content}
    </svg>
  );
}
