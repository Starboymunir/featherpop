"use client";

// The egg, drawn in the same style as the app's icons (a dark outline, flat
// colour, a light side and a shaded side), and how it breaks.
//
// `crackLevel` is 0..4:
//   0 = whole
//   1 = the first crack: in from the right-hand edge, with two small splits
//   2 = that crack has run on past the middle, and another has started on the left
//   3 = the two have met, so the break goes right round, and a chip has fallen out
//   4 = the top has lifted along the break and light shows from inside
// (The hatch itself is EggHatchReveal.)
//
// Every level keeps what the level before it showed and adds to it, and all
// the cracks lie along one line (BREAK), the line the shell finally opens on.
// A crack is drawn as a shape that is widest where it started and thins to
// nothing at its tip, with a pale lip under it, which is what makes it read as
// a split in a shell and not a line drawn on top.

import { useId } from "react";
import type { EggColor } from "@/lib/child-profile";

interface Props {
  color: EggColor;
  crackLevel: number; // 0..4
  size?: number;
  hovering?: boolean;
}

type Pt = [number, number];

const O = "#2a0f6b"; // outline, as in FpIcon
const INSIDE = "#1b0744";
const SHELL = "M80 12C40 12 14 80 14 124c0 42 30 66 66 66s66-24 66-66C146 80 120 12 80 12Z";

/** Where the shell breaks: an uneven line round the egg, from past its left edge to past its right. */
const BREAK: Pt[] = [
  [8, 88], [19.5, 86], [29, 77], [39, 91], [50, 73], [61, 90], [73, 79], [85, 95], [97, 77], [108, 89], [119, 75], [129, 88], [140.5, 82], [152, 80],
];
const line = (pts: Pt[]) => "M" + pts.map(([x, y]) => `${x} ${y}`).join("L");

/** A crack along `pts`: `from` wide at its first point, thinning evenly to `to` at its last. */
function crack(pts: Pt[], from: number, to = 0): string {
  const up: string[] = [];
  const down: string[] = [];
  pts.forEach(([x, y], i) => {
    const [ax, ay] = pts[Math.max(0, i - 1)];
    const [bx, by] = pts[Math.min(pts.length - 1, i + 1)];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    const half = (from + (to - from) * (i / (pts.length - 1))) / 2;
    const nx = (-(by - ay) / len) * half;
    const ny = ((bx - ax) / len) * half;
    up.push(`${(x + nx).toFixed(1)} ${(y + ny).toFixed(1)}`);
    down.unshift(`${(x - nx).toFixed(1)} ${(y - ny).toFixed(1)}`);
  });
  return `M${up.join("L")}L${down.join("L")}Z`;
}

type Crack = [points: Pt[], widthAtStart: number];
/** The cracks along the break line at levels 1 and 2 (at 3 the whole line is open). */
const ALONG: Record<1 | 2, Crack[]> = {
  1: [[[...BREAK.slice(8)].reverse(), 3.4]], // in from the right edge
  2: [
    [[...BREAK.slice(5)].reverse(), 3.8], // the same crack, run on past the middle
    [BREAK.slice(0, 4).concat([[46, 80]]), 3.2], // a second one, in from the left
  ],
};
/** The small splits off the break line that each level adds. */
const SPLITS: Record<1 | 2 | 3, Crack[]> = {
  1: [
    [[[119, 75], [123, 64], [119, 56], [122, 49]], 2.4],
    [[[108, 89], [104, 99], [108, 106]], 2],
  ],
  2: [
    [[[85, 95], [88, 106], [83, 114]], 2.2],
    [[[73, 79], [70, 68], [75, 60]], 2.2],
  ],
  3: [
    [[[39, 91], [36, 103], [41, 112], [38, 121]], 2.4],
    [[[50, 73], [47, 62], [52, 54]], 2.2],
    [[[129, 88], [131, 100], [127, 109]], 2.2],
  ],
};
/** Which of those splits lie above the break (they go up with the top at level 4). */
const SPLITS_ABOVE: Crack[] = [SPLITS[1][0], SPLITS[2][1], SPLITS[3][1]];
const SPLITS_BELOW: Crack[] = [SPLITS[1][1], SPLITS[2][0], SPLITS[3][0], SPLITS[3][2]];
/** The piece that falls out at level 3. */
const CHIP: Pt[] = [[85, 95], [97, 77], [108, 89], [101, 98], [92, 102]];

interface Palette {
  main: string;
  light: string;
  shade: string;
  /** Three colours for the spots. */
  spots: [string, string, string];
}
const PALETTES: Record<EggColor, Palette> = {
  purple: { main: "#b99bff", light: "#e8dcff", shade: "#8a5cf0", spots: ["#ff4fa8", "#ffc933", "#49b6ff"] },
  blue: { main: "#7fd0ff", light: "#d6f1ff", shade: "#3f9fe0", spots: ["#ffc933", "#ff4fa8", "#ffffff"] },
  pink: { main: "#ff8cc6", light: "#ffd3ea", shade: "#e84f9c", spots: ["#ffc933", "#8a4bff", "#ffffff"] },
  gold: { main: "#ffd04a", light: "#fff0a3", shade: "#f09a1c", spots: ["#ff4fa8", "#8a4bff", "#ffffff"] },
  silver: { main: "#d9dfee", light: "#f6f8fd", shade: "#a9b3cc", spots: ["#49b6ff", "#8a4bff", "#ff4fa8"] },
  rainbow: { main: "#ff8cc6", light: "#ffffff", shade: "#5a2bd6", spots: ["#ffffff", "#ffffff", "#ffffff"] },
};
const RAINBOW = ["#ff4fa8", "#ffc933", "#3fd68f", "#49b6ff", "#8a4bff"];

/** The whole painted shell: colour, light and shade, spots, outline. */
function Shell({ color, clip }: { color: EggColor; clip: string }) {
  const p = PALETTES[color];
  const [a, b, c] = p.spots;
  return (
    <>
      <g clipPath={`url(#${clip})`}>
        <path d={SHELL} fill={p.main} />
        {color === "rainbow"
          ? RAINBOW.map((fill, i) => (
              <path key={fill} d={`M-40 ${44 + i * 38}L200 ${-36 + i * 38}v38L-40 ${82 + i * 38}Z`} fill={fill} />
            ))
          : null}
        {/* the shaded side and underside */}
        <path d="M146 124c0 42-30 66-66 66-21 0-39-8-51-22 14 9 31 13 48 10 34-5 57-32 60-68 1-13-1-27-5-40 9 18 14 37 14 54Z" fill={p.shade} opacity={color === "rainbow" ? 0.35 : 0.55} />
        {/* the light side */}
        <path d="M64 24C39 47 26 88 26 122c0 13 3 25 9 35-3-42 5-95 29-133Z" fill={p.light} opacity={color === "rainbow" ? 0.45 : 0.8} />
        {/* spots */}
        <circle cx="54" cy="122" r="8" fill={a} />
        <circle cx="103" cy="131" r="9.5" fill={b} />
        <circle cx="76" cy="156" r="7" fill={c} />
        <circle cx="121" cy="106" r="5" fill={a} />
        <circle cx="72" cy="50" r="6" fill={b} />
        <circle cx="100" cy="58" r="4.500" fill={c} />
        <circle cx="42" cy="158" r="3.500" fill={b} />
        {/* gloss */}
        <ellipse cx="55" cy="56" rx="7.500" ry="15" transform="rotate(24 55 56)" fill="#fff" opacity={0.85} />
        <circle cx="45" cy="84" r="3.600" fill="#fff" opacity={0.8} />
      </g>
      <path d={SHELL} fill="none" stroke={O} strokeWidth={6} strokeLinejoin="round" />
    </>
  );
}

export function EggSvg({ color, crackLevel, size = 200, hovering = false }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const level = Math.max(0, Math.min(4, Math.round(crackLevel)));
  const p = PALETTES[color];
  const shell = `egg-${uid}-shell`;
  const top = `egg-${uid}-top`;
  const bottom = `egg-${uid}-bottom`;
  const glow = `egg-${uid}-glow`;
  const edge = line(BREAK);

  // The splits from earlier levels, and (apart, so they can pop in) the ones this level adds.
  const older = ([1, 2, 3] as const).filter((n) => n < level).flatMap((n) => SPLITS[n]);
  const newest = level >= 1 && level <= 3 ? SPLITS[level as 1 | 2 | 3] : [];

  const cracks = (list: Crack[]) =>
    list.map(([pts, w], i) => (
      <g key={i}>
        {/* the pale lip of the shell, just under the split */}
        <path d={line(pts)} fill="none" stroke="#fff" strokeWidth={1.400} strokeLinecap="round" strokeLinejoin="round" opacity={0.6} transform="translate(0.800 1.700)" />
        <path d={crack(pts, w)} fill={O} />
      </g>
    ));

  return (
    <svg
      viewBox="0 0 160 200"
      width={size}
      height={(size * 200) / 160}
      className={`egg-svg ${hovering ? "is-hovering" : ""}`}
      role="img"
      aria-label={`${color} egg${level === 0 ? "" : level === 4 ? ", about to hatch" : ", cracked"}`}
    >
      <defs>
        <clipPath id={shell}>
          <path d={SHELL} />
        </clipPath>
        <clipPath id={top}>
          <path d={`${edge}L170 -20L-10 -20Z`} />
        </clipPath>
        <clipPath id={bottom}>
          <path d={`${edge}L170 220L-10 220Z`} />
        </clipPath>
        <radialGradient id={glow} cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#fffbe0" stopOpacity={1} />
          <stop offset="0.45" stopColor="#ffd75e" stopOpacity={0.85} />
          <stop offset="1" stopColor="#ffd75e" stopOpacity={0} />
        </radialGradient>
      </defs>

      {/* the shadow it stands on */}
      <ellipse cx="80" cy="192.500" rx="44" ry="5.500" fill="#0c0222" opacity={0.28} />

      {level < 4 ? (
        <>
          <Shell color={color} clip={shell} />
          <g clipPath={`url(#${shell})`}>
            {level === 3 ? (
              <>
                {/* the break is now right round the egg */}
                <path d={edge} fill="none" stroke="#fff" strokeWidth={1.400} strokeLinejoin="round" opacity={0.6} transform="translate(0.800 2.200)" />
                <path d={edge} fill="none" stroke={O} strokeWidth={3.400} strokeLinejoin="round" />
                {/* a chip has fallen out: the dark inside shows, with a rim of shell thickness */}
                <path d={line(CHIP) + "Z"} fill={INSIDE} stroke={O} strokeWidth={2.400} strokeLinejoin="round" />
                <path d="M88 95.500 97 81l8 8.500" fill="none" stroke={p.light} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" opacity={0.9} />
              </>
            ) : null}
            {level === 1 || level === 2 ? cracks(ALONG[level]) : null}
            {cracks(older)}
            <g className="egg-svg-crack-layer">{cracks(newest)}</g>
          </g>
        </>
      ) : (
        <>
          {/* Drawn a little smaller, standing on the same spot, so the lifted top stays in the picture. */}
          <g transform="translate(80 190) scale(0.93) translate(-80 -190)">
            {/* the bottom half */}
            <g clipPath={`url(#${bottom})`}>
              <Shell color={color} clip={shell} />
              <g clipPath={`url(#${shell})`}>{cracks(SPLITS_BELOW)}</g>
            </g>
            {/* its open top: the dark inside, then the light coming out of it */}
            <g clipPath={`url(#${shell})`}>
              <path d={`${edge}L152 66L8 66Z`} fill={INSIDE} />
            </g>
            <ellipse cx="80" cy="78" rx="74" ry="26" fill={`url(#${glow})`} />
            <ellipse cx="80" cy="80" rx="46" ry="11" fill="#fffbe0" opacity={0.9} />
            <g clipPath={`url(#${shell})`}>
              <path d={edge} fill="none" stroke={O} strokeWidth={4} strokeLinejoin="round" />
            </g>
            {/* rays of that light, out past the shell on both sides */}
            {([[4, 74, -62], [-2, 58, -38], [156, 70, 62], [162, 54, 38]] as const).map(([x, y, turn]) => (
              <path key={x} d={`M${x} ${y}v-11`} stroke="#ffe27a" strokeWidth={3.400} strokeLinecap="round" transform={`rotate(${turn} ${x} ${y})`} />
            ))}
            {/* the top half, lifted and tipped */}
            <g transform="translate(-4 -17) rotate(-8 80 84)" className="egg-svg-crack-layer">
              <g clipPath={`url(#${top})`}>
                <Shell color={color} clip={shell} />
                <g clipPath={`url(#${shell})`}>
                  {cracks(SPLITS_ABOVE)}
                  <path d={edge} fill="none" stroke={O} strokeWidth={4} strokeLinejoin="round" />
                </g>
              </g>
            </g>
            {/* bits of shell */}
            <path d="M149 40l9-4-1 9Z" fill={p.main} stroke={O} strokeWidth={2.200} strokeLinejoin="round" />
            <path d="M9 46l-7 3 6 5Z" fill={p.light} stroke={O} strokeWidth={2.200} strokeLinejoin="round" />
          </g>
        </>
      )}

      {/* Sparkles while it is being shown off (a crack milestone). */}
      {hovering ? (
        <g className="egg-svg-sparkle-overlay">
          <circle cx="22" cy="40" r="2.600" fill="#fff" />
          <circle cx="142" cy="34" r="3" fill="#fff" />
          <circle cx="14" cy="150" r="2.200" fill="#fff" />
          <circle cx="148" cy="160" r="2.600" fill="#fff" />
        </g>
      ) : null}
    </svg>
  );
}
