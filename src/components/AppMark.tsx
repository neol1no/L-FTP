export function AppMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
      <rect width="20" height="20" rx="6" fill="var(--color-accent)" />
      <path
        d="M7 14V6m0 0L4.5 8.5M7 6l2.5 2.5M13 6v8m0 0-2.5-2.5M13 14l2.5-2.5"
        fill="none"
        stroke="var(--color-on-accent)"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
