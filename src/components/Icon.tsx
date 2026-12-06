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
  compare: {
    viewBox: 16,
    content: <path d="M4 13V3M4 3 2 5M4 3l2 2M12 3v10M12 13l-2-2M12 13l2-2" />,
  },
  eye: {
    viewBox: 16,
    content: (
      <path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8ZM8 6.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6Z" />
    ),
  },
  "eye-off": {
    viewBox: 16,
    content: (
      <path d="M2 2l12 12M6.4 4a6 6 0 0 1 1.6-.5c4 0 6.5 4.5 6.5 4.5a11 11 0 0 1-1.7 2.2M4 5.2A11 11 0 0 0 1.5 8S4 12.5 8 12.5c1 0 1.9-.3 2.7-.7" />
    ),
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
  plug: {
    viewBox: 16,
    content: <path d="M6 2v3M10 2v3M4.5 5h7v2.5a3.5 3.5 0 0 1-7 0zM8 11v3" />,
  },
  forward: { viewBox: 16, content: <path d="m6 3.5 4.5 4.5L6 12.5" /> },
  pin: {
    viewBox: 16,
    content: (
      <path d="M9.5 2.5 13.5 6.5l-1.5.5-2 2 .5 3-1 1-2.5-2.5L3 13.5 2.5 13l3-2.5L3 8l1-1 3 .5 2-2z" />
    ),
  },
  power: {
    viewBox: 16,
    strokeWidth: 1.6,
    content: <path d="M8 2v5.5M4.7 4.2a5 5 0 1 0 6.6 0" />,
  },
  keyboard: {
    viewBox: 16,
    content: (
      <path d="M2 4.5h12v7H2zM4.5 7h.01M7 7h.01M9.5 7h.01M12 7h.01M5 9.5h6" />
    ),
  },
  palette: {
    viewBox: 16,
    content: (
      <>
        <path d="M8 2a6 6 0 1 0 0 12c1 0 1.5-.7 1.2-1.5-.3-.9.2-1.5 1.2-1.5H12a2 2 0 0 0 2-2c0-3-2.7-7-6-7z" />
        <path d="M5 7.5h.01M7.5 5h.01M10.5 6h.01" />
      </>
    ),
  },
  bell: {
    viewBox: 16,
    content: <path d="M4 11V7a4 4 0 0 1 8 0v4l1 1.5H3zM6.5 14h3" />,
  },
  shield: {
    viewBox: 16,
    content: <path d="M8 2 3 4v4c0 3 2 5 5 6 3-1 5-3 5-6V4z" />,
  },
  info: {
    viewBox: 16,
    content: (
      <>
        <circle cx="8" cy="8" r="6" />
        <path d="M8 7.5V11M8 5.2h.01" />
      </>
    ),
  },
  copy: {
    viewBox: 16,
    content: <path d="M5.5 5.5h7v7h-7zM3.5 10.5v-7h7" />,
  },
  brush: {
    viewBox: 16,
    content: (
      <path d="M12.5 2.5 6.5 8.5l1 1 6-6zM6 9c-1.7 0-2.5 1.3-2.5 3 0 .6-.5 1-1 1 .8.8 2 1 3 .5s1.5-1.5 1.5-2.5" />
    ),
  },
  bolt: { viewBox: 16, content: <path d="M9 2 4 9h3.5L7 14l5-7H8.5z" /> },
  check: {
    viewBox: 16,
    strokeWidth: 1.8,
    content: <path d="m3.5 8.5 3 3 6-7" />,
  },
  transfers: {
    viewBox: 16,
    content: (
      <path d="M5 13V3M2.5 5.5 5 3l2.5 2.5M11 3v10M8.5 10.5 11 13l2.5-2.5" />
    ),
  },
  trash: {
    viewBox: 16,
    content: (
      <path d="M3 4.5h10M6.5 4.5v-2h3v2M4.5 4.5l.5 9h6l.5-9M7 7v4M9 7v4" />
    ),
  },
  pencil: {
    viewBox: 16,
    content: <path d="M3 13l.5-3L11 2.5 13.5 5 6 12.5zM9.5 4l2.5 2.5" />,
  },
  open: {
    viewBox: 16,
    content: <path d="M9.5 2.5h4v4M13.5 2.5 7.5 8.5M12 9.5v3.5H3V4h3.5" />,
  },
  sun: {
    viewBox: 16,
    content: (
      <>
        <circle cx="8" cy="8" r="2.6" />
        <path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1" />
      </>
    ),
  },
  moon: {
    viewBox: 16,
    content: <path d="M12.5 9.5A5 5 0 0 1 6.5 3.5a5.5 5.5 0 1 0 6 6z" />,
  },
  clear: { viewBox: 16, content: <path d="M3 8h10M5 5l-2 3 2 3" /> },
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
