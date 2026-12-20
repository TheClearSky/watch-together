/**
 * The icon set: the design's hand-drawn 20 px sprite as React components. 20 px grid, 1.5 px stroke, round caps
 * and joins, `currentColor`. Drawn at 14 / 20 / 24 px only (the drawing scales, the grid stays 20).
 * MIT, our own drawings. Edit the drawings here,
 * never add an emoji icon anywhere in the app.
 */
import type { ReactElement, SVGProps } from 'react';

const DRAWINGS = {
  play: <path d="M6.6 4.6v10.8c0 .5.5.8.9.5l8.4-5.4c.4-.2.4-.8 0-1L7.5 4.1c-.4-.3-.9 0-.9.5z" fill="currentColor" stroke="none"/>,
  pause: <path d="M7 4.5v11M13 4.5v11" strokeWidth={2.2}/>,
  back10: <><path d="M3.8 10.6A6.3 6.3 0 1 0 5.9 5.4"/><path d="M5.9 2.6v2.9h2.9"/><path d="M8.3 8.6l1.1-.8v4.8"/><ellipse cx="12.4" cy="10.2" rx="1.3" ry="2.4"/></>,
  fwd10: <><path d="M16.2 10.6A6.3 6.3 0 1 1 14.1 5.4"/><path d="M14.1 2.6v2.9h-2.9"/><path d="M7.8 8.6l1.1-.8v4.8"/><ellipse cx="11.9" cy="10.2" rx="1.3" ry="2.4"/></>,
  vol: <><path d="M3.5 8v4h3l4 3.2V4.8L6.5 8z"/><path d="M13.6 7.4a3.6 3.6 0 0 1 0 5.2"/><path d="M15.6 5.2a6.6 6.6 0 0 1 0 9.6"/></>,
  mute: <><path d="M3.5 8v4h3l4 3.2V4.8L6.5 8z"/><path d="M13.5 8l4 4M17.5 8l-4 4"/></>,
  cc: <><rect x="2.5" y="4.5" width="15" height="11" rx="1.5"/><path d="M9 8.6a1.9 1.9 0 1 0 0 2.8M14.2 8.6a1.9 1.9 0 1 0 0 2.8"/></>,
  sliders: <><path d="M3 6h7.5M14.5 6H17M3 10h2.5M9.5 10H17M3 14h8.5M15.5 14H17"/><circle cx="12.5" cy="6" r="1.8"/><circle cx="7.5" cy="10" r="1.8"/><circle cx="13.5" cy="14" r="1.8"/></>,
  full: <path d="M3.5 7.5v-4h4M12.5 3.5h4v4M16.5 12.5v4h-4M7.5 16.5h-4v-4"/>,
  projector: <><rect x="2.5" y="7" width="10" height="7.5" rx="1"/><circle cx="7.5" cy="10.75" r="2"/><path d="M12.5 9.2l5-2.4v7.9l-5-2.4"/><path d="M5 7V5.5M10 7V5.5"/></>,
  link: <><path d="M8.6 11.4a3 3 0 0 0 4.2 0l2.6-2.6a3 3 0 0 0-4.2-4.2l-1 1"/><path d="M11.4 8.6a3 3 0 0 0-4.2 0l-2.6 2.6a3 3 0 0 0 4.2 4.2l1-1"/></>,
  copy: <><rect x="6.5" y="6.5" width="10" height="10" rx="1"/><path d="M13.5 6.5v-2a1 1 0 0 0-1-1h-8a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h2"/></>,
  qr: <><rect x="3.5" y="3.5" width="5" height="5"/><rect x="11.5" y="3.5" width="5" height="5"/><rect x="3.5" y="11.5" width="5" height="5"/><path d="M11.5 11.5h2v2M16.5 11.5v0M11.5 16.5h5v-2.5M14.5 14v0"/></>,
  door: <><path d="M5.5 17V3.5h9V17"/><path d="M3 17h14"/><circle cx="12" cy="10.5" r=".8" fill="currentColor" stroke="none"/></>,
  remote: <><rect x="6.5" y="2.5" width="7" height="15" rx="1.5"/><circle cx="10" cy="6.5" r="1.4"/><path d="M8.6 10.5h2.8M8.6 13h2.8"/></>,
  chat: <path d="M3.5 5a1.5 1.5 0 0 1 1.5-1.5h10A1.5 1.5 0 0 1 16.5 5v7a1.5 1.5 0 0 1-1.5 1.5H9l-3.5 3v-3H5A1.5 1.5 0 0 1 3.5 12z"/>,
  reel: <><rect x="3.5" y="3.5" width="13" height="13" rx="1"/><path d="M6.5 3.5v13M13.5 3.5v13M3.5 7h3M3.5 10h3M3.5 13h3M13.5 7h3M13.5 10h3M13.5 13h3"/></>,
  folder: <><path d="M2.5 6V5a1.5 1.5 0 0 1 1.5-1.5h3.2l1.8 2h7A1.5 1.5 0 0 1 17.5 7v7.5A1.5 1.5 0 0 1 16 16H4a1.5 1.5 0 0 1-1.5-1.5z"/><path d="M2.5 8h15"/></>,
  file: <><path d="M5 2.5h6.5l3.5 3.5v11.5H5z"/><path d="M11.5 2.5V6H15"/><path d="M8.5 10v4l3.2-2z"/></>,
  more: <><circle cx="4.5" cy="10" r="1.3" fill="currentColor" stroke="none"/><circle cx="10" cy="10" r="1.3" fill="currentColor" stroke="none"/><circle cx="15.5" cy="10" r="1.3" fill="currentColor" stroke="none"/></>,
  close: <path d="M5 5l10 10M15 5L5 15"/>,
  check: <path d="M4.5 10.5l3.5 3.5 7.5-8"/>,
  lock: <><rect x="4.5" y="9" width="11" height="8" rx="1"/><path d="M7 9V6.5a3 3 0 0 1 6 0V9"/></>,
  hand: <path d="M7 10V4.8a1.2 1.2 0 0 1 2.4 0V9.5M9.4 9V3.7a1.2 1.2 0 0 1 2.4 0V9M11.8 9V4.8a1.2 1.2 0 0 1 2.4 0V11c0 3.6-2.1 6-5.2 6-2.2 0-3.4-1-4.6-3L3.1 11.3a1.2 1.2 0 0 1 2-1.3L7 12"/>,
  download: <><path d="M10 3.5v9M6.5 9l3.5 3.5L13.5 9"/><path d="M4 14.5v2h12v-2"/></>,
  retry: <><path d="M16 10a6 6 0 1 1-1.8-4.3"/><path d="M14.5 2.8v3.4h-3.4"/></>,
  seal: <><circle cx="10" cy="10" r="4.2"/><path d="M10 2.5v1.8M10 15.7v1.8M2.5 10h1.8M15.7 10h1.8M4.7 4.7l1.3 1.3M14 14l1.3 1.3M4.7 15.3L6 14M14 6l1.3-1.3"/></>,
  shield: <><path d="M10 2.8l5.8 2.2v4.6c0 3.6-2.4 6.3-5.8 7.6-3.4-1.3-5.8-4-5.8-7.6V5z"/><path d="M7.4 10l1.8 1.8 3.4-3.6"/></>,
  dice: <><rect x="3.5" y="3.5" width="13" height="13" rx="2"/><circle cx="7.2" cy="7.2" r="1" fill="currentColor" stroke="none"/><circle cx="12.8" cy="7.2" r="1" fill="currentColor" stroke="none"/><circle cx="10" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="7.2" cy="12.8" r="1" fill="currentColor" stroke="none"/><circle cx="12.8" cy="12.8" r="1" fill="currentColor" stroke="none"/></>,
  pencil: <><path d="M12.8 4.2l3 3L7.5 15.5l-3.8.8.8-3.8z"/><path d="M11 6l3 3"/></>,
  send: <><path d="M3.5 10L16.5 4l-4 12.5-2.6-5.4z"/><path d="M9.9 11.1L16.5 4"/></>,
  plus: <path d="M10 4v12M4 10h12"/>,
  chev: <path d="M5.5 8l4.5 4.5L14.5 8"/>,
  chevr: <path d="M8 5.5l4.5 4.5L8 14.5"/>,
  ext: <><path d="M11.5 3.5h5v5M16.5 3.5L9.5 10.5"/><path d="M14.5 11.5v4a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h4"/></>,
  search: <><circle cx="8.8" cy="8.8" r="5.3"/><path d="M12.7 12.7l3.8 3.8"/></>,
  shuffle: <><path d="M3 6h2.5c3.5 0 5.5 8 9 8H17M3 14h2.5c1.4 0 2.6-1.3 3.6-3M11 8.9C12 7.2 13.1 6 14.5 6H17"/><path d="M15 4l2 2-2 2M15 12l2 2-2 2"/></>,
  next: <><path d="M5 5v10l7.5-5z"/><path d="M15 5v10"/></>,
  eye: <><path d="M2.5 10s2.8-5 7.5-5 7.5 5 7.5 5-2.8 5-7.5 5-7.5-5-7.5-5z"/><circle cx="10" cy="10" r="2.2"/></>,
  tree: <><path d="M4 3.5v12.5M4 7h4M4 12h4"/><rect x="8.5" y="5" width="8" height="4" rx=".8"/><rect x="8.5" y="10" width="8" height="4" rx=".8"/></>,
  mail: <><rect x="2.5" y="4.5" width="15" height="11" rx="1"/><path d="M3 5.5l7 5.5 7-5.5"/></>,
  phone: <><rect x="5.5" y="2.5" width="9" height="15" rx="1.5"/><path d="M9 15h2"/></>,
  wa: <><path d="M4.2 16l.9-3.1A6.3 6.3 0 1 1 7.6 15z"/><path d="M8 7.4c.2 1.9 2 3.9 4.2 4.4l.9-1-1.5-.7-.6.6c-.8-.4-1.4-1-1.8-1.8l.6-.6-.7-1.5z" strokeWidth={1}/></>,
  tg: <path d="M3 9.6l13.5-5.3-2.3 11.4-4.1-3.1-2.1 2 .4-3.2 5.3-4.8-6.6 4.1z"/>,
  fb: <path d="M11.5 17v-6.2h2.2l.3-2.5h-2.5V6.8c0-.7.2-1.2 1.2-1.2H14V3.4c-.3 0-1-.1-1.9-.1-1.9 0-3.2 1.2-3.2 3.3v1.8H6.8v2.5h2.1V17"/>,
  ig: <><rect x="3.5" y="3.5" width="13" height="13" rx="3.5"/><circle cx="10" cy="10" r="3"/><circle cx="14" cy="6" r=".7" fill="currentColor" stroke="none"/></>,
  sms: <><path d="M3.5 5a1.5 1.5 0 0 1 1.5-1.5h10A1.5 1.5 0 0 1 16.5 5v7a1.5 1.5 0 0 1-1.5 1.5H9l-3.5 3v-3H5A1.5 1.5 0 0 1 3.5 12z"/><path d="M7 8.5h6"/></>,
  share: <><path d="M10 12.5V3.5M6.5 7L10 3.5 13.5 7"/><path d="M5 10H4v6.5h12V10h-1"/></>,
  leave: <><path d="M8 3.5H4.5v13H8"/><path d="M12.5 6.5L16 10l-3.5 3.5M16 10H8"/></>,
  wifi: <><path d="M2.5 8a10.6 10.6 0 0 1 15 0M5 10.7a7 7 0 0 1 10 0M7.5 13.4a3.5 3.5 0 0 1 5 0"/><circle cx="10" cy="16" r=".9" fill="currentColor" stroke="none"/></>,
  book: <path d="M3.5 4.5h4.5a2 2 0 0 1 2 2v10a1.5 1.5 0 0 0-1.5-1.5h-5zM16.5 4.5H12a2 2 0 0 0-2 2v10a1.5 1.5 0 0 1 1.5-1.5h5z"/>,
  bug: <><rect x="6.5" y="6" width="7" height="10" rx="3.5"/><path d="M8 6V4.5M12 6V4.5M6.5 9.5h-3M16.5 9.5h-3M6.5 13h-3M16.5 13h-3M10 9v7"/></>,
  trash: <path d="M4 6h12M8 6V4h4v2M5.5 6l.8 10.5h7.4L14.5 6"/>,
  rename: <><path d="M3.5 14.5h13"/><path d="M11.8 3.8l2.4 2.4L8 12.4H5.6V10z"/></>,
  save: <><path d="M4 3.5h9.5l2.5 2.5v10.5H4z"/><path d="M7 3.5v4h5.5v-4M7 16.5v-5h6v5"/></>,
  stack: <><rect x="3.5" y="7.5" width="9" height="9" rx="1"/><path d="M6.5 7.5v-2a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-3"/></>,
  info: <><circle cx="10" cy="10" r="7"/><path d="M10 9v4.5"/><circle cx="10" cy="6.6" r=".9" fill="currentColor" stroke="none"/></>,
  stop: <rect x="5" y="5" width="10" height="10" rx="1"/>,
  relay: <><circle cx="4.5" cy="10" r="2"/><circle cx="15.5" cy="10" r="2"/><path d="M6.5 10h7"/><path d="M10 5v-1.5M10 16.5V15"/></>,
  deck: <><rect x="3.5" y="6.5" width="11" height="10" rx="1"/><path d="M6.5 6.5v-2h10v10h-2"/></>,
  chevu: <path d="M5.5 12l4.5-4.5 4.5 4.5"/>,
  unfold: <><path d="M4 3.5h12M4 16.5h12"/><path d="M7 9l3-3 3 3M7 11l3 3 3-3"/></>,
  arrowup: <path d="M10 16V4M5.5 8.5L10 4l4.5 4.5"/>,
  clock: <><circle cx="10" cy="10" r="6.5"/><path d="M10 6.5V10l2.5 1.5"/></>,
  flag: <path d="M5 17V3.5M5 4h9l-2 3.2 2 3.3H5"/>,
} satisfies Record<string, ReactElement>;

export type IconName = keyof typeof DRAWINGS;
export type IconSize = 14 | 20 | 24;

/** Every icon name, in the sprite's order (the gallery draws them all). */
export const ICON_NAMES = Object.keys(DRAWINGS) as IconName[];

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'children'> {
  name: IconName;
  /** 14, 20 (default) or 24 px. */
  size?: IconSize;
  /** A spoken name: the icon becomes an image. Without it the icon is decoration (aria-hidden). */
  label?: string;
}

export function Icon({ name, size = 20, label, className, ...rest }: IconProps) {
  const cls = `wt-ic${size === 20 ? '' : ` wt-ic--${size}`}${className ? ` ${className}` : ''}`;
  return (
    <svg
      className={cls}
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
      {...rest}
    >
      {DRAWINGS[name]}
    </svg>
  );
}
