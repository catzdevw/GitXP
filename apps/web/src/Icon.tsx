// Shared interface icons from the Meet the Party design.
const icons = {
  left: (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <path d="M20 12H4m7-7-7 7 7 7" />
    </svg>
  ),
  right: (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <path d="M4 12h16m-7-7 7 7-7 7" />
    </svg>
  ),
  help: (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <circle cx="12" cy="12" r="9.5" />
      <path d="M9 9a3 3 0 1 1 4.45 2.63C12 12.5 12 13 12 13.7M12 17v.1" />
    </svg>
  ),
  lock: (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <rect x="5" y="10.5" width="14" height="10.5" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2" />
    </svg>
  ),
  key: (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <circle cx="16" cy="8" r="5.3" />
      <path d="m12 12-9 9m3-3 2 2m1-5 2 2" />
    </svg>
  ),
  tune: (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <path d="M3 6h5m4 0h9M3 17h10m4 0h4" />
      <circle cx="10" cy="6" r="2.4" />
      <circle cx="15" cy="17" r="2.4" />
    </svg>
  ),
  check: (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <path d="m4 12 5 5L20 6" strokeWidth="2.6" />
    </svg>
  ),
  search: (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <circle cx="10" cy="10" r="6.7" />
      <path d="m15 15 6 6" />
    </svg>
  ),
  calendar: (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M7 3v4m10-4v4M8 15h2m4 0h2" />
    </svg>
  ),
  globe: (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <circle cx="12" cy="12" r="9.5" />
      <ellipse cx="12" cy="12" rx="4.5" ry="9.5" />
      <path d="M3 12h18" />
    </svg>
  ),
  repo: (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <path d="M5 20a2 2 0 0 1 2-2h12V3H7a2 2 0 0 0-2 2v15q0 1.5 2 1.5h12M9 7h6M9 11h4" />
    </svg>
  ),
  sync: (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <path d="M4 10a8 8 0 0 1 14-3l2 2V4m0 5h-5m5 5a8 8 0 0 1-14 3l-2-2v5m0-5h5" />
    </svg>
  ),
  chevron: (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  ),
  next: (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <path d="m9 5 7 7-7 7" />
    </svg>
  ),
  trophy: (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <path d="M6 3h12v5a6 6 0 0 1-12 0Zm6 11v6m-4 1h8m-10-16H2v2q0 5 6 5m10-7h4v2q0 5-6 5" />
    </svg>
  ),
  ship: (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <circle cx="6" cy="5" r="2.2" />
      <circle cx="18" cy="11" r="2.2" />
      <circle cx="6" cy="19" r="2.2" />
      <path d="M6 7v10m0-10q2 4 10 4" />
    </svg>
  ),
  review: (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <path d="M21 13a3 3 0 0 1-3 3H9l-5 4V6a2 2 0 0 1 2-2h12a3 3 0 0 1 3 3Z" />
      <path d="m9 10 2 2 4-4" />
    </svg>
  ),
  collab: (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <circle cx="9" cy="7" r="4" />
      <path d="M2 21v-2a7 5 0 0 1 14 0v2m0-18q7 4 0 8m2 4q4 0 4 6" />
    </svg>
  ),
  issue: (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v6m0 4v.1" />
    </svg>
  ),
  out: (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <path d="M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5" />
    </svg>
  ),
  user: (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <circle cx="12" cy="7" r="4" />
      <path d="M4 21v-2a7 5 0 0 1 7-5h2a7 5 0 0 1 7 5v2" />
    </svg>
  ),
  share: (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="5" r="3" />
      <circle cx="18" cy="19" r="3" />
      <path d="m9 10 6-4m-6 8 6 4" />
    </svg>
  ),
  settings: (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <path d="M10 2h4l.7 2.5 2 .9 2.3-1.1 2.3 3.7-1.9 2.1v3.8l1.9 2.1-2.3 3.7-2.3-1.1-2 .9L14 22h-4l-.7-2.5-2-.9L5 19.7 2.7 16l1.9-2.1v-3.8L2.7 8 5 4.3l2.3 1.1 2-.9Z" />
      <circle cx="12" cy="12" r="3.6" />
    </svg>
  ),
  download: (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <path d="M12 2v13m-5-5 5 5 5-5M4 15v6h16v-6" />
    </svg>
  ),
  eye: (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <path d="M2 12Q12-3 22 12 12 27 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  ),
  moon: (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <path d="M20.6 14A9 9 0 0 1 10 3.4a9 9 0 1 0 10.6 10.6Z" />
    </svg>
  ),
  sun: (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M2 12h2m16 0h2M12 2v2m0 16v2M5 5l1 1m12 12 1 1m-14 0 1-1M18 6l1-1" />
    </svg>
  ),
  clock: (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 6v6l4 2" />
    </svg>
  ),
  pen: (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <path d="M4 16 17 3l4 4L8 20l-5 1zm10-10 4 4" />
    </svg>
  ),
  github: (
    <svg aria-hidden="true" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  ),
  spark: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M10 1C11 9 13 10 20 11Q11 13 10 22Q8 13 0 11Q9 10 10 1M19 0Q19 5 24 5Q19 6 19 10Q18 6 14 5Q18 5 19 0M19 15Q19 19 23 19Q19 20 19 24Q18 20 15 19Q18 19 19 15" />
    </svg>
  ),
};
export type IconName = keyof typeof icons;
export function Icon({ name }: { name: IconName }) {
  return icons[name];
}
