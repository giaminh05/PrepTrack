import type { ReactNode } from 'react'

const symbols = {
  inventory: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M8 13h3m3 3h3" /></>,
  count: <><path d="M9 4H6a2 2 0 0 0-2 2v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V6a2 2 0 0 0-2-2h-3" /><rect x="9" y="2" width="6" height="4" rx="1" /><path d="m8 13 2.5 2.5L16 10" /></>,
  prep: <><path d="M8 4h8M7 7h10v3l2 3v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6l2-3V7Zm-2 7h14m-9 3h4" /></>,
  transfer: <><path d="M2 5h13v12H2zm13 4h4l3 4v4h-7M2 17h3m3 0h8m4 0h2" /><circle cx="6.5" cy="18" r="2" /><circle cx="18.5" cy="18" r="2" /></>,
  alerts: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-9 12a3 3 0 0 0 6 0" /></>,
  staff: <><circle cx="9" cy="7" r="3" /><path d="M3 20v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2m1-16a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v2" /></>,
  pin: <><path d="M19 10c0 5-7 10-7 10s-7-5-7-10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2" /></>,
  time: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  calendar: <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M8 3v4m8-4v4M4 10h16" /></>,
  search: <><circle cx="10.5" cy="10.5" r="5.5" /><path d="m15 15 5 5" /></>,
  filter: <path d="M4 6h16M7 12h10m-7 6h4" />,
  refresh: <><path d="M20 11a8 8 0 0 0-14-5L3 9m0-5v5h5m-4 4a8 8 0 0 0 14 5l3-3m0 5v-5h-5" /></>,
  right: <path d="M4 12h15m-6-6 6 6-6 6" />,
  chevron: <path d="m6 9 6 6 6-6" />,
  exit: <path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5m4-12 4 4-4 4m4-4H8" />,
  warning: <><path d="M10.5 4.4a1.7 1.7 0 0 1 3 0l7.6 13.2a1.7 1.7 0 0 1-1.5 2.4H4.4a1.7 1.7 0 0 1-1.5-2.4Z" /><path d="M12 9v4m0 3h.01" /></>,
  check: <path d="m5 12 4 4L19 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  print: <><path d="M6 8V3h12v5m0 9h3v-6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v6h3m0-3h12v7H6z" /><path d="M17 12h1" /></>,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></>,
  history: <><path d="M4 11a8 8 0 1 1 2 6m-2-6V6m0 5h5m3-4v5l3 2" /></>,
} satisfies Record<string, ReactNode>

export type IconName = keyof typeof symbols

export default function Icon({ name, className }: { name: IconName; className?: string }) {
  return <svg className={className ?? 'icon'} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {symbols[name]}
  </svg>
}
