import React from 'react';

type IconProps = React.SVGProps<SVGSVGElement>;
const base = (p: IconProps) => ({
  viewBox: '0 0 16 16',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.4,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  ...p,
});

export const IconBack = (p: IconProps) => (
  <svg {...base(p)}><path d="M10 3 5 8l5 5" /><path d="M5.5 8H13" /></svg>
);
export const IconChevronRight = (p: IconProps) => (
  <svg {...base(p)}><path d="m6 3.5 4.5 4.5L6 12.5" /></svg>
);
export const IconPlay = (p: IconProps) => (
  <svg {...base(p)}><path d="M4.5 3.2v9.6L12.5 8z" fill="currentColor" stroke="none" /></svg>
);
export const IconPause = (p: IconProps) => (
  <svg {...base(p)}><rect x="4" y="3" width="2.8" height="10" rx="0.5" fill="currentColor" stroke="none" /><rect x="9.2" y="3" width="2.8" height="10" rx="0.5" fill="currentColor" stroke="none" /></svg>
);
export const IconStepBack = (p: IconProps) => (
  <svg {...base(p)}><path d="M4 3v10" /><path d="m11.5 3.5-5 4.5 5 4.5" /></svg>
);
export const IconStepForward = (p: IconProps) => (
  <svg {...base(p)}><path d="M12 3v10" /><path d="m4.5 3.5 5 4.5-5 4.5" /></svg>
);
export const IconToStart = (p: IconProps) => (
  <svg {...base(p)}><path d="M3.5 3v10" /><path d="M12.5 3.5v9L6.5 8z" fill="currentColor" stroke="none" /></svg>
);
export const IconToEnd = (p: IconProps) => (
  <svg {...base(p)}><path d="M12.5 3v10" /><path d="M3.5 3.5v9L9.5 8z" fill="currentColor" stroke="none" /></svg>
);
export const IconUndo = (p: IconProps) => (
  <svg {...base(p)}><path d="M3.5 6.5h6a3.5 3.5 0 0 1 0 7H7" /><path d="M6 4 3 6.5 6 9" /></svg>
);
export const IconRedo = (p: IconProps) => (
  <svg {...base(p)}><path d="M12.5 6.5h-6a3.5 3.5 0 0 0 0 7H9" /><path d="M10 4l3 2.5-3 2.5" /></svg>
);
export const IconReset = (p: IconProps) => (
  <svg {...base(p)}><path d="M3 8a5 5 0 1 0 1.4-3.5L3 6" /><path d="M3 2.5V6h3.5" /></svg>
);
export const IconShuffle = (p: IconProps) => (
  <svg {...base(p)}><path d="M2.5 4.5h2.2l6.6 7h2.2" /><path d="M2.5 11.5h2.2l1.8-1.9" /><path d="M9.5 6.4l1.8-1.9h2.2" /><path d="m11.8 2.8 1.9 1.7-1.9 1.7" /><path d="m11.8 9.8 1.9 1.7-1.9 1.7" /></svg>
);
export const IconExport = (p: IconProps) => (
  <svg {...base(p)}><path d="M8 10V2.5" /><path d="m5 5.5 3-3 3 3" /><path d="M3 10.5v2a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-2" /></svg>
);
export const IconImport = (p: IconProps) => (
  <svg {...base(p)}><path d="M8 2.5V10" /><path d="m5 7 3 3 3-3" /><path d="M3 10.5v2a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-2" /></svg>
);
export const IconLock = (p: IconProps) => (
  <svg {...base(p)}><rect x="3.5" y="7" width="9" height="6.5" rx="1" /><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" /></svg>
);
export const IconUnlock = (p: IconProps) => (
  <svg {...base(p)}><rect x="3.5" y="7" width="9" height="6.5" rx="1" /><path d="M5.5 7V5a2.5 2.5 0 0 1 4.6-1.3" /></svg>
);
export const IconMaximize = (p: IconProps) => (
  <svg {...base(p)}><path d="M2.5 6V2.5H6" /><path d="M10 2.5h3.5V6" /><path d="M13.5 10v3.5H10" /><path d="M6 13.5H2.5V10" /></svg>
);
export const IconMinimize = (p: IconProps) => (
  <svg {...base(p)}><path d="M6 2.5V6H2.5" /><path d="M13.5 6H10V2.5" /><path d="M10 13.5V10h3.5" /><path d="M2.5 10H6v3.5" /></svg>
);
export const IconZoomIn = (p: IconProps) => (
  <svg {...base(p)}><circle cx="7" cy="7" r="4.2" /><path d="M10.2 10.2 13.5 13.5" /><path d="M7 5.2v3.6M5.2 7h3.6" /></svg>
);
export const IconZoomOut = (p: IconProps) => (
  <svg {...base(p)}><circle cx="7" cy="7" r="4.2" /><path d="M10.2 10.2 13.5 13.5" /><path d="M5.2 7h3.6" /></svg>
);
export const IconFit = (p: IconProps) => (
  <svg {...base(p)}><rect x="2.5" y="2.5" width="11" height="11" rx="0.5" strokeDasharray="2 2" /><rect x="5" y="5" width="6" height="6" /></svg>
);
export const IconActivity = (p: IconProps) => (
  <svg {...base(p)}><path d="M1.5 8h2.8l1.9-4.5 3.1 9L11.2 8h3.3" /></svg>
);
export const IconSidebarLeft = (p: IconProps) => (
  <svg {...base(p)}><rect x="2" y="2.5" width="12" height="11" rx="1" /><path d="M5.8 2.5v11" /></svg>
);
export const IconSidebarRight = (p: IconProps) => (
  <svg {...base(p)}><rect x="2" y="2.5" width="12" height="11" rx="1" /><path d="M10.2 2.5v11" /></svg>
);
export const IconSave = (p: IconProps) => (
  <svg {...base(p)}><path d="M3 2.5h8l2.5 2.5v8.5H3z" /><path d="M5.5 2.5V6h4.5V2.5" /><rect x="5" y="9" width="6" height="4.5" /></svg>
);
export const IconCopy = (p: IconProps) => (
  <svg {...base(p)}><rect x="5.5" y="5.5" width="8" height="8" rx="0.8" /><path d="M10.5 5.5v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2" /></svg>
);
export const IconTrash = (p: IconProps) => (
  <svg {...base(p)}><path d="M2.5 4.5h11" /><path d="M6 4.5V3h4v1.5" /><path d="M4.2 4.5 5 13h6l.8-8.5" /></svg>
);
export const IconHeart = ({ filled, ...p }: IconProps & { filled?: boolean }) => (
  <svg {...base(p)}><path d="M8 13.2s-5-3.2-5-6.9a2.8 2.8 0 0 1 5-1.7 2.8 2.8 0 0 1 5 1.7c0 3.7-5 6.9-5 6.9z" fill={filled ? 'currentColor' : 'none'} /></svg>
);
export const IconSearch = (p: IconProps) => (
  <svg {...base(p)}><circle cx="7" cy="7" r="4.2" /><path d="M10.3 10.3 13.5 13.5" /></svg>
);
export const IconPlus = (p: IconProps) => (
  <svg {...base(p)}><path d="M8 3v10M3 8h10" /></svg>
);
export const IconDiamond = ({ filled, ...p }: IconProps & { filled?: boolean }) => (
  <svg {...base(p)}><path d="M8 2.5 13 8l-5 5.5L3 8z" fill={filled ? 'currentColor' : 'none'} /></svg>
);
export const IconArrowUpRight = (p: IconProps) => (
  <svg {...base(p)}><path d="M4.5 11.5 11.5 4.5" /><path d="M5.5 4.5h6v6" /></svg>
);
export const IconClose = (p: IconProps) => (
  <svg {...base(p)}><path d="m4 4 8 8M12 4l-8 8" /></svg>
);
export const IconKeyboard = (p: IconProps) => (
  <svg {...base(p)}><rect x="1.8" y="3.5" width="12.4" height="9" rx="1" /><path d="M4.2 6.5h.5M7 6.5h.5M9.8 6.5h.5M12 6.5h.1M4.5 9.8h7" /></svg>
);
export const IconSun = (p: IconProps) => (
  <svg {...base(p)}><circle cx="8" cy="8" r="2.6" /><path d="M8 1.8v1.4M8 12.8v1.4M1.8 8h1.4M12.8 8h1.4M3.6 3.6l1 1M11.4 11.4l1 1M12.4 3.6l-1 1M4.6 11.4l-1 1" /></svg>
);
export const IconMoon = (p: IconProps) => (
  <svg {...base(p)}><path d="M12.8 10A5.2 5.2 0 1 1 6 3.2a4.3 4.3 0 0 0 6.8 6.8z" /></svg>
);
export const IconEdit = (p: IconProps) => (
  <svg {...base(p)}><path d="M10.8 2.8 13.2 5.2 5.6 12.8H3.2v-2.4z" /></svg>
);
export const IconPointer = (p: IconProps) => (
  <svg {...base(p)}><path d="M3.5 2.5 12 8.2l-3.7.7-1.6 3.6z" /></svg>
);
export const IconCheck = (p: IconProps) => (
  <svg {...base(p)}><path d="M3 8.5 6.3 12 13 4.5" /></svg>
);
export const IconWarning = (p: IconProps) => (
  <svg {...base(p)}><path d="M8 2.5 14 13H2z" /><path d="M8 6.5v3M8 11.2h.01" /></svg>
);
