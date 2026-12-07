// The app's own icons: one family drawn for Ms. Feather Pop, in the style of
// her painted art (the gold feather trophy, the "FP" coin) — chunky shapes,
// gold and jewel colours, a dark indigo outline, a light highlight.
//
// Used instead of emojis (which look different on every phone) and stock line
// icons. Drawn on a 48×48 grid; flat fills only, so they stay crisp at 20px
// and need no shared gradient definitions.

import type { ReactNode } from "react";

export type FpIconName =
  | "feather"
  | "trophy"
  | "crown"
  | "gift"
  | "star"
  | "medal1"
  | "medal2"
  | "medal3"
  | "castle"
  | "nest"
  | "letter"
  | "progress"
  | "hunt"
  | "bell"
  | "bellOff"
  | "versus"
  | "wheel"
  | "egg"
  | "book"
  | "music"
  | "check"
  | "sparkle"
  | "party"
  | "lock"
  | "wing"
  | "heart"
  | "fire";

const O = "#2a0f6b"; // outline
const GOLD = "#ffc933";
const GOLD_L = "#fff0a3";
const GOLD_D = "#f09a1c";
const PINK = "#ff4fa8";
const PINK_L = "#ffa3d4";
const PURPLE = "#8a4bff";
const PURPLE_L = "#c9b1ff";
const SKY = "#49b6ff";
const SKY_L = "#c4ecff";
const GREEN = "#3fd68f";
const BROWN = "#b06a30";
const FONT = "var(--font-baloo), 'Arial Rounded MT Bold', Arial, sans-serif";

/** Outlined shape. */
const line = { stroke: O, strokeWidth: 2.6, strokeLinejoin: "round", strokeLinecap: "round" } as const;
const thin = { stroke: O, strokeWidth: 1.8, strokeLinejoin: "round", strokeLinecap: "round" } as const;

/** Points of a star or burst with `n` tips. */
function burst(cx: number, cy: number, outer: number, inner: number, n = 5): string {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? inner : outer;
    const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
    pts.push(`${(cx + Math.cos(a) * r).toFixed(2)} ${(cy + Math.sin(a) * r).toFixed(2)}`);
  }
  return `M${pts.join("L")}Z`;
}

/** The feather, reused inside other icons. */
function FeatherShape({ main = GOLD, light = GOLD_L }: { main?: string; light?: string }) {
  return (
    <>
      <path d="M39 6C25 4.5 11 13.5 9.2 28.5c-.5 4 .4 7.2 2 9.3 3 1.4 7 1.5 11 .2C34 33.5 40.5 19.5 39 6Z" fill={main} {...line} />
      <path d="M36.4 8.6C25.5 9 15 17 12.6 29.5 22.5 25.5 31 17.5 36.4 8.6Z" fill={light} />
      <path d="M34.5 11 7.5 42" fill="none" {...line} />
      <path d="M22.4 24.6l7.6.9M16.8 30.8l7 1" fill="none" stroke={O} strokeWidth={2} strokeLinecap="round" />
    </>
  );
}

function Medal({ main, light, n }: { main: string; light: string; n: number }) {
  return (
    <>
      <path d="M13.5 4h8.5l4 14h-7.5Z" fill={PINK} {...line} />
      <path d="M34.5 4H26l-4 14h7.5Z" fill={PURPLE} {...line} />
      <circle cx="24" cy="30" r="13" fill={main} {...line} />
      <circle cx="24" cy="30" r="8.8" fill={light} stroke={O} strokeWidth={1.6} />
      <text x="24" y="34.7" textAnchor="middle" fontSize="13" fontWeight="800" fill={O} fontFamily={FONT}>
        {n}
      </text>
    </>
  );
}

function Bell() {
  return (
    <>
      <path d="M24 5.5c-7.5 0-12 5.6-12 13.500v8.500L7.5 34.500h33L36 27.500V19c0-7.900-4.500-13.500-12-13.500Z" fill={GOLD} {...line} />
      <path d="M17 19c0-5.200 2.400-8.600 6-9.600-1.600 2.600-2 6-2 9.600v8l-2.600 4.500h-4.600l3.200-5Z" fill={GOLD_L} />
      <circle cx="24" cy="39.500" r="3.600" fill={GOLD_D} {...line} />
    </>
  );
}

const WHEEL_COLOURS = [PINK, GOLD, SKY, PURPLE, GREEN, GOLD_L];

const ICONS = {
  feather: () => <FeatherShape />,

  trophy: () => (
    <>
      {["M14 12H9.5C7 12 7 22 15.500 22.500", "M34 12h4.500C41 12 41 22 32.500 22.500"].map((d) => (
        <g key={d}>
          <path d={d} fill="none" stroke={O} strokeWidth={6.600} strokeLinecap="round" />
          <path d={d} fill="none" stroke={GOLD} strokeWidth={2.200} strokeLinecap="round" />
        </g>
      ))}
      <path d="M13.500 7.500h21V19c0 6.600-4.400 11-10.500 11S13.500 25.600 13.500 19Z" fill={GOLD} {...line} />
      <path d="M17 10.500h4V20c0 3 .8 5 2 6.500-3.600-.6-6-3.400-6-7.500Z" fill={GOLD_L} />
      <path d={burst(27.500, 17.500, 4.800, 2.100)} fill="#fff7cf" stroke={O} strokeWidth={1.400} strokeLinejoin="round" />
      <path d="M21 30h6v5h-6Z" fill={GOLD_D} {...line} />
      <path d="M15 35h18a1.500 1.500 0 0 1 1.500 1.500V41h-21v-4.500A1.500 1.500 0 0 1 15 35Z" fill={GOLD} {...line} />
    </>
  ),

  crown: () => (
    <>
      <path d="M8 33 5.500 15l9.500 8L24 9l9 14 9.500-8L40 33Z" fill={GOLD} {...line} />
      <path d="M11 31.500 9.600 20l6 5 2.400-3.800L16 31.500Z" fill={GOLD_L} />
      <rect x="8" y="33" width="32" height="7" rx="2" fill={GOLD_D} {...line} />
      <circle cx="5.500" cy="14" r="3" fill={PINK} stroke={O} strokeWidth={2} />
      <circle cx="24" cy="8.500" r="3.200" fill={SKY} stroke={O} strokeWidth={2} />
      <circle cx="42.500" cy="14" r="3" fill={PINK} stroke={O} strokeWidth={2} />
      <path d="M24 34.200l2.600 2.300-2.600 2.300-2.600-2.300Z" fill={PINK} stroke={O} strokeWidth={1.400} strokeLinejoin="round" />
    </>
  ),

  gift: () => (
    <>
      <rect x="8.500" y="21" width="31" height="21" rx="3" fill={PINK} {...line} />
      <rect x="6" y="14" width="36" height="9" rx="3" fill={PINK_L} {...line} />
      <rect x="20.500" y="14" width="7" height="28" fill={GOLD} stroke={O} strokeWidth={2} />
      <path d="M24 14C19 5 9.500 6 12 11.500 13.200 14 19.500 14.600 24 14Z" fill={GOLD} {...line} />
      <path d="M24 14c5-9 14.500-8 12-2.500C34.800 14 28.500 14.600 24 14Z" fill={GOLD} {...line} />
      <circle cx="24" cy="14" r="2.600" fill={GOLD_D} stroke={O} strokeWidth={2} />
    </>
  ),

  star: () => (
    <>
      <path d={burst(24, 25, 20, 8.800)} fill={GOLD} {...line} />
      <path d="M24 10.500 20.600 19.800 12 20.600c4-.2 7.600 0 10.600 1Z" fill={GOLD_L} />
    </>
  ),

  medal1: () => <Medal main={GOLD} light={GOLD_L} n={1} />,
  medal2: () => <Medal main="#bcc6dc" light="#f1f4fb" n={2} />,
  medal3: () => <Medal main="#e39a5c" light="#ffd6b0" n={3} />,

  castle: () => (
    <>
      <rect x="6.500" y="22" width="10" height="20" fill={PURPLE_L} {...line} />
      <rect x="31.500" y="22" width="10" height="20" fill={PURPLE_L} {...line} />
      <rect x="15.500" y="16" width="17" height="26" fill="#e6daff" {...line} />
      <path d="M5 22.500 11.500 11 18 22.500Z" fill={PINK} {...line} />
      <path d="M30 22.500 36.500 11 43 22.500Z" fill={PINK} {...line} />
      <path d="M13.500 16.500 24 3.500l10.500 13Z" fill={PINK} {...line} />
      <path d="M20 42v-8a4 4 0 0 1 8 0v8Z" fill={GOLD} {...line} />
      <rect x="21.600" y="20.500" width="4.800" height="6" rx="2.200" fill={GOLD} stroke={O} strokeWidth={1.600} />
    </>
  ),

  nest: () => (
    <>
      <g transform="translate(11 -3) scale(.66)">
        <FeatherShape />
      </g>
      <path d="M5 27h38c0 9.500-8 15-19 15S5 36.500 5 27Z" fill={BROWN} {...line} />
      <path d="M11 32c5 2 9 2 13 .5M21 37.500c5 1.200 9.500.6 14-2M10 28c8 2.400 20 2.400 28 0" fill="none" stroke="#e6b071" strokeWidth={2} strokeLinecap="round" />
    </>
  ),

  letter: () => (
    <>
      <circle cx="24" cy="24" r="19" fill={PINK} {...line} />
      <circle cx="24" cy="24" r="14.800" fill="none" stroke="#fff" strokeWidth={1.800} opacity={0.75} />
      <text x="24" y="31.400" textAnchor="middle" fontSize="21" fontWeight="800" fill="#fff" fontFamily={FONT}>
        A
      </text>
    </>
  ),

  progress: () => (
    <>
      <rect x="7" y="29" width="9" height="13" rx="2.500" fill={SKY} {...line} />
      <rect x="19.500" y="21" width="9" height="21" rx="2.500" fill={PURPLE} {...line} />
      <rect x="32" y="12" width="9" height="30" rx="2.500" fill={PINK} {...line} />
      <path d={burst(12.500, 14, 8, 3.500)} fill={GOLD} stroke={O} strokeWidth={2} strokeLinejoin="round" />
    </>
  ),

  hunt: () => (
    <>
      <path d="M30 30l11 11" fill="none" stroke={O} strokeWidth={7.600} strokeLinecap="round" />
      <path d="M30 30l11 11" fill="none" stroke={BROWN} strokeWidth={3} strokeLinecap="round" />
      <circle cx="20" cy="20" r="13.500" fill={SKY_L} stroke={O} strokeWidth={3.200} />
      <g transform="translate(9.300 9) scale(.45)">
        <FeatherShape />
      </g>
    </>
  ),

  bell: () => <Bell />,
  bellOff: () => (
    <>
      <Bell />
      <path d="M8 8l32 32" fill="none" stroke={O} strokeWidth={7.400} strokeLinecap="round" />
      <path d="M8 8l32 32" fill="none" stroke={PINK} strokeWidth={3} strokeLinecap="round" />
    </>
  ),

  versus: () => (
    <>
      <path d={burst(24, 24, 21.500, 15.500, 10)} fill={PINK} {...line} />
      <text x="24" y="29.600" textAnchor="middle" fontSize="15.500" fontWeight="800" fill="#fff" fontFamily={FONT}>
        VS
      </text>
    </>
  ),

  wheel: () => (
    <>
      {WHEEL_COLOURS.map((fill, i) => {
        const a0 = (i / 6) * Math.PI * 2 - Math.PI / 2;
        const a1 = ((i + 1) / 6) * Math.PI * 2 - Math.PI / 2;
        const p = (a: number) => `${(24 + Math.cos(a) * 19).toFixed(2)} ${(25 + Math.sin(a) * 19).toFixed(2)}`;
        return <path key={i} d={`M24 25L${p(a0)}A19 19 0 0 1 ${p(a1)}Z`} fill={fill} stroke={O} strokeWidth={1.600} strokeLinejoin="round" />;
      })}
      <circle cx="24" cy="25" r="19" fill="none" {...line} />
      <circle cx="24" cy="25" r="4.200" fill="#fff" stroke={O} strokeWidth={2} />
      <path d="M24 10.500 19.800 2.500h8.400Z" fill="#fff" {...thin} />
    </>
  ),

  egg: () => (
    <>
      <path d="M24 5C15 5 9 18 9 28c0 9 6 15 15 15s15-6 15-15C39 18 33 5 24 5Z" fill={PURPLE_L} {...line} />
      <path d="M21 9.500c-5 3.500-8 11.500-8 18.500 0 3 .8 5.500 2.200 7.500C13.600 29 15 16.500 21 9.500Z" fill="#efe6ff" />
      <circle cx="19.500" cy="24" r="3.200" fill={PINK} />
      <circle cx="30" cy="31" r="3.800" fill={GOLD} />
      <circle cx="28.500" cy="17" r="2.300" fill={SKY} />
    </>
  ),

  book: () => (
    <>
      <path d="M24 12C19.500 8 11.500 7.600 6 9.500V38c5.500-1.800 13.500-1.400 18 2.500 4.500-3.900 12.500-4.300 18-2.500V9.500C36.500 7.600 28.500 8 24 12Z" fill="#fff7e6" {...line} />
      <path d="M24 12v28.500" fill="none" stroke={O} strokeWidth={2.200} />
      <path d="M10 16c3.500-.8 7-.5 10 1M10 22c3.500-.8 7-.5 10 1M10 28c3.500-.8 7-.5 10 1" fill="none" stroke={PURPLE_L} strokeWidth={2} strokeLinecap="round" />
      <path d={burst(33, 22, 7, 3.100)} fill={GOLD} stroke={O} strokeWidth={1.800} strokeLinejoin="round" />
    </>
  ),

  music: () => (
    <>
      <path d="M18 12v22M39 8v22" fill="none" stroke={O} strokeWidth={2.800} strokeLinecap="round" />
      <path d="M18 9.500 39 5.500v7L18 16.500Z" fill={PURPLE} {...line} />
      <ellipse cx="13" cy="35" rx="6.200" ry="5" fill={PINK} {...line} />
      <ellipse cx="34" cy="31" rx="6.200" ry="5" fill={PINK} {...line} />
    </>
  ),

  check: () => (
    <>
      <circle cx="24" cy="24" r="19" fill={GREEN} {...line} />
      <path d="M14.500 24.500l6.500 6.500L34 17.500" fill="none" stroke="#fff" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),

  sparkle: () => (
    <>
      <path d="M21 6c1.700 9 4.200 13.800 15 18-10.800 4.200-13.300 9-15 18-1.700-9-4.200-13.800-15-18 10.800-4.200 13.300-9 15-18Z" fill={GOLD} {...line} />
      <path d="M38 4c.7 3.600 1.700 5.500 6 7.200-4.300 1.700-5.300 3.600-6 7.200-.7-3.600-1.700-5.500-6-7.200 4.300-1.700 5.300-3.600 6-7.200Z" fill="#fff" {...thin} />
    </>
  ),

  party: () => (
    <>
      <path d="M19 12c1.400 7.400 3.500 11.300 12.500 14.800C22.500 30.300 20.400 34.200 19 41.600c-1.400-7.400-3.500-11.300-12.500-14.800C15.500 23.300 17.600 19.400 19 12Z" fill={GOLD} {...line} />
      <path d={burst(36.500, 13, 7.500, 3.300)} fill={PINK} {...thin} />
      <circle cx="37" cy="35" r="4" fill={SKY} {...thin} />
      <rect x="27" y="5" width="5" height="5" rx="1.200" transform="rotate(20 29.500 7.500)" fill={PURPLE} {...thin} />
      <circle cx="8" cy="11" r="2.600" fill={GREEN} {...thin} />
    </>
  ),

  lock: () => (
    <>
      <path d="M16 22v-6.500a8 8 0 0 1 16 0V22" fill="none" stroke={O} strokeWidth={7} strokeLinecap="round" />
      <path d="M16 22v-6.500a8 8 0 0 1 16 0V22" fill="none" stroke="#dfe4f5" strokeWidth={2.600} strokeLinecap="round" />
      <rect x="9.500" y="21" width="29" height="21" rx="5" fill={GOLD} {...line} />
      <path d="M13.500 25h5v13h-2a3 3 0 0 1-3-3Z" fill={GOLD_L} />
      <circle cx="24" cy="30" r="3" fill={O} />
      <path d="M24 30v6" fill="none" stroke={O} strokeWidth={2.800} strokeLinecap="round" />
    </>
  ),

  // Her wing: three rows of feathers, white at the shoulder to pink and blue at the tips.
  wing: () => (
    <>
      <path d="M5 21c9-9 23-13 38-11-1 5-4 9-8.500 11 1 4-1.500 7.500-6 9-.2 4-3.500 6.800-8 7-1.500 3-5.500 4.200-9.500 3C7 37.500 4 30 5 21Z" fill="#fff" {...line} />
      <path d="M42.800 10.200C42 15 39 19 34.500 21c-4 .6-8-.2-11-2 6-4 12.500-7 19.300-8.800Z" fill={PINK_L} />
      <path d="M35.500 21c1 4-1.500 7.500-6 9-3.500.2-6.500-1-9-3 4.500-3 9.500-5 15-6Z" fill={SKY_L} />
      <path d="M29.500 30c-.2 4-3.500 6.800-8 7-2.600-.4-4.600-1.800-6-4 4-2 9-3 14-3Z" fill={PURPLE_L} />
      <path d="M5 21c9-9 23-13 38-11-1 5-4 9-8.500 11 1 4-1.500 7.500-6 9-.2 4-3.500 6.800-8 7-1.500 3-5.500 4.200-9.500 3C7 37.500 4 30 5 21Z" fill="none" {...line} />
      <path d="M34.500 21c-5 .6-10-.4-13-2.600M29.500 30c-4 .4-8-.6-10.500-3M21.500 37c-3 0-5.500-1.400-7-3.600" fill="none" {...thin} />
    </>
  ),

  heart: () => (
    <>
      <path d="M24 41.500C10 31.500 5.500 24 5.500 17 5.500 11 10 7 15 7c3.600 0 6.800 2 9 5.400C26.200 9 29.400 7 33 7c5 0 9.500 4 9.500 10 0 7-4.500 14.500-18.500 24.500Z" fill={PINK} {...line} />
      <path d="M15 10.500c-3.300 0-6 2.700-6 6.500 0 1.500.3 3 1 4.600C10.600 16.500 12.500 13 17.500 11c-.8-.3-1.600-.5-2.500-.5Z" fill={PINK_L} />
    </>
  ),
} as Record<FpIconName, () => ReactNode>;

ICONS.fire = () => (
  <>
    <path d="M25 4c1.500 8 11 11.500 11 22.500C36 35 30.800 42 24 42s-12-7-12-15c0-5 2.600-8.400 4-12.500 2 1.800 3 4 3.200 6.500C22 17 25.500 11 25 4Z" fill={GOLD_D} {...line} />
    <path d="M24.500 22c1 4 5 5.500 5 10.500 0 3.600-2.500 6.500-5.500 6.500s-5.500-2.900-5.500-6.500c0-2.400 1.200-4 2-6 .9.8 1.500 1.800 1.700 3 .9-1.800 2.500-4.200 2.300-7.500Z" fill={GOLD_L} />
  </>
);

export function FpIcon({
  name,
  size = 24,
  className,
  label,
}: {
  name: FpIconName;
  /** Pixels, or a CSS length such as "1.15em" to follow the text it sits in. */
  size?: number | string;
  className?: string;
  /** Read out by screen readers. Leave out when the icon sits next to its own text. */
  label?: string;
}) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      className={`fp-icon ${className ?? ""}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {ICONS[name]()}
    </svg>
  );
}

export const FP_ICON_NAMES = Object.keys(ICONS) as FpIconName[];
