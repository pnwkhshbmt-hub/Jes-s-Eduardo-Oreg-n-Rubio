import type { SVGProps } from "react";

/** Iconografía lineal propia: trazo 1.5, retícula 24×24, extremos redondeados. */
const base = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.5,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

type IconProps = SVGProps<SVGSVGElement>;

export const IconAdd = (p: IconProps) => (
  <svg {...base} {...p}>
    <rect x="4" y="4" width="16" height="16" rx="4" />
    <path d="M12 8.5v7M8.5 12h7" />
  </svg>
);

export const IconPending = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M9 6.5h10M9 12h10M9 17.5h10" />
    <path d="m4 6.5 1 1 2-2M4 12h2M4 17.5h2" />
  </svg>
);

export const IconPerformance = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M4 19.5h16" />
    <path d="M6.5 15.5 10 11l3 2.5 4.5-6" />
    <circle cx="17.5" cy="7.5" r="1" fill="currentColor" />
  </svg>
);

export const IconAssistant = (p: IconProps) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="8" strokeOpacity="0.45" />
    <path d="M6.35 6.35a8 8 0 0 1 11.3 0" />
    <circle cx="12" cy="12" r="2.25" fill="currentColor" stroke="none" />
  </svg>
);

export const IconHome = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M4.5 10.5 12 4.5l7.5 6V19a.5.5 0 0 1-.5.5h-4.5v-5h-5v5H5a.5.5 0 0 1-.5-.5z" />
  </svg>
);

export const IconArrow = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M5 12h14M13.5 6.5 19 12l-5.5 5.5" />
  </svg>
);

export const IconOffline = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 4-2.4M19 13a10 10 0 0 0-2.6-1.8M2 9.5a15 15 0 0 1 4.5-2.8M22 9.5A15 15 0 0 0 11 5.6" />
    <circle cx="12" cy="20" r="0.75" fill="currentColor" />
  </svg>
);

export const IconAlert = (p: IconProps) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.75v5M12 16.25v.01" />
  </svg>
);

export const IconCheck = (p: IconProps) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="m8.5 12.25 2.25 2.25 4.75-4.75" />
  </svg>
);

export const IconSignOut = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M14 4.5h3.5a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H14" />
    <path d="M10 8 6 12l4 4M6 12h9.5" />
  </svg>
);

export const IconSettings = (p: IconProps) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="2.75" />
    <path d="M12 3.5v2.25M12 18.25v2.25M3.5 12h2.25M18.25 12h2.25M6 6l1.6 1.6M16.4 16.4 18 18M6 18l1.6-1.6M16.4 7.6 18 6" />
  </svg>
);

export const IconBell = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5H5z" />
    <path d="M10 20.5a2.2 2.2 0 0 0 4 0" />
  </svg>
);
