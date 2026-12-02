// Feather artwork for Feather Pile — drawn in code as SVG, so every design
// (colour × marking) is crisp at any size and needs no image files.
//
// Each colour has its own silhouette (slender, round-tipped, fluffy…) and
// each marking is painted inside it. featherMarkup() returns the inner SVG
// for one design in a 100 × 150 box; the React side wraps it in a <symbol>
// once per design and stamps it with <use>, so a 54-feather pile stays cheap.
//
// Pure string building: the markup is made only from the constants below
// (never from user input).

import type { FeatherType } from "./missions";
import type { FeatherPattern } from "./feather-designs";

export const ART_W = 100;
export const ART_H = 150;

interface Palette {
  light: string;
  base: string;
  dark: string;
  deep: string; // outline + dark markings
  eye: [string, string, string]; // outer, middle, pupil
}

const PALETTES: Record<FeatherType, Palette> = {
  courage: { light: "#ffd3e6", base: "#ff5c9d", dark: "#e0257a", deep: "#8a0f4a", eye: ["#fff1b8", "#35c9f0", "#3a1670"] },
  wind: { light: "#d4f3ff", base: "#4fc3ff", dark: "#1a8fe0", deep: "#0b4c8c", eye: ["#fff1b8", "#ff7ab8", "#14306e"] },
  confidence: { light: "#eadbff", base: "#a874ff", dark: "#7438e0", deep: "#3f178f", eye: ["#fff1b8", "#3fe0b8", "#2a0f6b"] },
  wisdom: { light: "#cdfaeb", base: "#33d9b0", dark: "#0fa384", deep: "#0a5c50", eye: ["#fff1b8", "#ff8a5c", "#0c3a52"] },
  joy: { light: "#fff6c2", base: "#ffd53f", dark: "#f5a800", deep: "#9a5f00", eye: ["#ffffff", "#ff6aa8", "#5a2a8f"] },
  falcon: { light: "#ffd9bf", base: "#ff7d33", dark: "#e44d0c", deep: "#8a2a05", eye: ["#fff1b8", "#35c9f0", "#4a1505"] },
};

interface Notch {
  side: -1 | 1;
  t: number;
  depth: number;
}

interface Shape {
  half: number; // widest half-width
  widest: number; // 0 (tip) … 1 (base): where the vane is widest
  tipPow: number; // < 1 round tip, > 1 sharp tip
  basePow: number;
  bend: number; // sideways bow of the shaft
  lean: number; // left vane narrower than right
  scallop: number; // wavy edge (fluffy plume)
  notches: Notch[]; // splits in the edge
}

const SHAPES: Record<FeatherType, Shape> = {
  // Classic, generous feather.
  courage: { half: 33, widest: 0.5, tipPow: 0.95, basePow: 0.7, bend: 3, lean: 0.06, scallop: 0, notches: [{ side: 1, t: 0.36, depth: 0.3 }, { side: -1, t: 0.6, depth: 0.28 }] },
  // Slender and swept, like it is caught in a breeze.
  wind: { half: 27, widest: 0.56, tipPow: 1.5, basePow: 0.8, bend: 9, lean: 0.14, scallop: 0, notches: [{ side: 1, t: 0.5, depth: 0.3 }] },
  // Broad with a round tip.
  confidence: { half: 34, widest: 0.36, tipPow: 0.5, basePow: 0.95, bend: -2, lean: 0.03, scallop: 0, notches: [{ side: -1, t: 0.52, depth: 0.26 }] },
  // Long oval with two splits.
  wisdom: { half: 29, widest: 0.46, tipPow: 0.72, basePow: 0.6, bend: -5, lean: 0.08, scallop: 0, notches: [{ side: 1, t: 0.3, depth: 0.26 }, { side: -1, t: 0.48, depth: 0.26 }, { side: 1, t: 0.68, depth: 0.3 }] },
  // Soft fluffy plume with a wavy edge.
  joy: { half: 33, widest: 0.5, tipPow: 0.6, basePow: 0.62, bend: 2, lean: 0, scallop: 0.075, notches: [] },
  // Sharp, angular flight feather.
  falcon: { half: 30, widest: 0.64, tipPow: 1.25, basePow: 0.5, bend: 5, lean: 0.2, scallop: 0, notches: [{ side: 1, t: 0.28, depth: 0.32 }, { side: -1, t: 0.74, depth: 0.3 }] },
};

const TOP = 10;
const BASE = 111;
const QUILL = 143;
const NOTCH_LEN = 0.085;

const r = (n: number) => Math.round(n * 10) / 10;
const yAt = (t: number) => TOP + (BASE - TOP) * t;
const xcAt = (s: Shape, t: number) => 50 + s.bend * Math.sin(Math.PI * Math.min(1, Math.max(0, t)));

function halfWidth(s: Shape, t: number, side: -1 | 1): number {
  let w =
    t < s.widest
      ? Math.pow(Math.sin(((t / s.widest) * Math.PI) / 2), s.tipPow)
      : Math.pow(Math.cos((((t - s.widest) / (1 - s.widest)) * Math.PI) / 2), s.basePow);
  w *= s.half * (side < 0 ? 1 - s.lean : 1 + s.lean * 0.4);
  if (s.scallop) w *= 1 + s.scallop * Math.sin(t * Math.PI * 13);
  for (const n of s.notches) {
    if (n.side === side && t >= n.t && t < n.t + NOTCH_LEN) w *= 1 - n.depth * (1 - (t - n.t) / NOTCH_LEN);
  }
  return Math.max(0, w);
}

function edge(s: Shape, t: number, side: -1 | 1, scale = 1): [number, number] {
  return [xcAt(s, t) + side * halfWidth(s, t, side) * scale, yAt(t)];
}

/** Sample points down one edge, with an extra point just before each split so the cut is crisp. */
function samples(s: Shape, side: -1 | 1): number[] {
  const ts: number[] = [];
  for (let i = 0; i <= 56; i++) ts.push(i / 56);
  for (const n of s.notches) if (n.side === side) ts.push(n.t - 0.002, n.t);
  return ts.sort((a, b) => a - b);
}

const pts = (list: [number, number][]) => list.map(([x, y]) => `${r(x)} ${r(y)}`).join(" L");

function vanePath(s: Shape): string {
  const right = samples(s, 1).map((t) => edge(s, t, 1));
  const left = samples(s, -1)
    .reverse()
    .map((t) => edge(s, t, -1));
  return `M${pts(right)} L${pts(left)} Z`;
}

function halfPath(s: Shape, side: -1 | 1): string {
  const centre: [number, number][] = [];
  for (let i = 0; i <= 20; i++) centre.push([xcAt(s, i / 20), yAt(i / 20)]);
  const rim = samples(s, side)
    .reverse()
    .map((t) => edge(s, t, side));
  return `M${pts(centre)} L${pts(rim)} Z`;
}

function barbsPath(s: Shape): string {
  let d = "";
  for (let i = 0; i < 15; i++) {
    const t = 0.16 + i * 0.056;
    const te = t - 0.1;
    for (const side of [-1, 1] as const) {
      const [ex, ey] = edge(s, te, side, 0.9);
      d += `M${r(xcAt(s, t))} ${r(yAt(t))} L${r(ex)} ${r(ey)}`;
    }
  }
  return d;
}

function shaftPath(s: Shape, from: number, to: number): string {
  const line: [number, number][] = [];
  for (let i = 0; i <= 16; i++) {
    const t = from + ((to - from) * i) / 16;
    line.push([xcAt(s, t), yAt(t)]);
  }
  return `M${pts(line)}`;
}

function patternMarkup(pattern: FeatherPattern, s: Shape, p: Palette): string {
  switch (pattern) {
    case "plain":
      return "";
    case "bars": {
      let out = "";
      for (const t of [0.27, 0.44, 0.61, 0.78]) {
        const x = xcAt(s, t);
        const y = yAt(t);
        out += `<path d="M${r(x - 46)} ${r(y + 9)} Q${r(x)} ${r(y - 9)} ${r(x + 46)} ${r(y + 9)}" fill="none" stroke="${p.deep}" stroke-width="7.5" stroke-linecap="round" opacity="0.9"/>`;
      }
      return out;
    }
    case "dots": {
      const spots: [number, -1 | 1, number, number][] = [
        [0.2, 1, 0.3, 4.6],
        [0.31, -1, 0.55, 5.6],
        [0.42, 1, 0.56, 6],
        [0.55, -1, 0.52, 6.2],
        [0.66, 1, 0.5, 5.8],
        [0.78, -1, 0.42, 5],
        [0.86, 1, 0.36, 4.2],
      ];
      return spots
        .map(([t, side, frac, rad]) => {
          const x = xcAt(s, t) + side * halfWidth(s, t, side) * frac;
          return `<circle cx="${r(x)}" cy="${r(yAt(t))}" r="${rad}" fill="#fffdf5" stroke="${p.deep}" stroke-opacity="0.35" stroke-width="1"/>`;
        })
        .join("");
    }
    case "eye": {
      const t = Math.max(0.3, s.widest - 0.12);
      const x = xcAt(s, t);
      const y = yAt(t);
      const k = Math.min(halfWidth(s, t, -1), halfWidth(s, t, 1));
      return (
        `<ellipse cx="${r(x)}" cy="${r(y)}" rx="${r(k * 0.74)}" ry="${r(k * 0.9)}" fill="${p.eye[0]}" stroke="${p.deep}" stroke-opacity="0.45" stroke-width="1.2"/>` +
        `<ellipse cx="${r(x)}" cy="${r(y + 1.5)}" rx="${r(k * 0.52)}" ry="${r(k * 0.64)}" fill="${p.eye[1]}"/>` +
        `<ellipse cx="${r(x)}" cy="${r(y + 3)}" rx="${r(k * 0.3)}" ry="${r(k * 0.38)}" fill="${p.eye[2]}"/>` +
        `<circle cx="${r(x - k * 0.1)}" cy="${r(y - k * 0.06)}" r="${r(k * 0.09)}" fill="#ffffff" opacity="0.9"/>`
      );
    }
    case "tip": {
      const y = yAt(0.3);
      const x = xcAt(s, 0.3);
      return (
        `<path d="M0 0 H100 V${r(y - 4)} Q${r(x)} ${r(y + 12)} 0 ${r(y - 4)} Z" fill="#fffaf0"/>` +
        `<path d="M0 ${r(y - 4)} Q${r(x)} ${r(y + 12)} 100 ${r(y - 4)}" fill="none" stroke="${p.deep}" stroke-width="5.5" opacity="0.92"/>`
      );
    }
    case "split":
      return `<path d="${halfPath(s, -1)}" fill="${p.deep}" opacity="0.8"/>`;
  }
}

/** Inner SVG for one feather design in a 0 0 100 150 box. `uid` must be unique per design on the page. */
export function featherMarkup(color: FeatherType, pattern: FeatherPattern, uid: string): string {
  const s = SHAPES[color];
  const p = PALETTES[color];
  const vane = vanePath(s);
  const bx = xcAt(s, 1);
  const quill = `M${r(bx)} ${BASE - 4} Q${r(bx + s.bend * 0.25)} ${r((BASE + QUILL) / 2)} ${r(50 + s.bend * 0.45)} ${QUILL}`;
  const fluff = [
    [-9, -7, 6.5],
    [9, -6, 6.5],
    [-4.5, 0.5, 6],
    [5, 1.5, 6],
    [0, -4, 7],
  ]
    .map(([dx, dy, rad]) => `<circle cx="${r(bx + dx)}" cy="${r(BASE + dy)}" r="${rad}"/>`)
    .join("");
  const grad = `fg-${uid}`;
  const clip = `fc-${uid}`;
  return (
    `<defs>` +
    `<linearGradient id="${grad}" x1="0" y1="0" x2="0.25" y2="1">` +
    `<stop offset="0" stop-color="${p.light}"/><stop offset="0.38" stop-color="${p.base}"/><stop offset="1" stop-color="${p.dark}"/>` +
    `</linearGradient>` +
    `<clipPath id="${clip}"><path d="${vane}"/></clipPath>` +
    `</defs>` +
    // Soft shadow, then a cream "sticker" edge so feathers stay readable on any background.
    `<g transform="translate(0 4)" fill="#1e1046" stroke="#1e1046" stroke-width="9" stroke-linejoin="round" stroke-linecap="round" opacity="0.2"><path d="${vane}"/><path d="${quill}" fill="none"/></g>` +
    `<g fill="#fffaf0" stroke="#fffaf0" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"><path d="${vane}"/>${fluff}<path d="${quill}" fill="none" stroke-width="10"/></g>` +
    `<g fill="${p.deep}" stroke="${p.deep}" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"><path d="${vane}"/>${fluff}<path d="${quill}" fill="none" stroke-width="5.6"/></g>` +
    `<g fill="${p.light}">${fluff}</g>` +
    `<path d="${quill}" fill="none" stroke="#fff3d6" stroke-width="3" stroke-linecap="round"/>` +
    `<path d="${vane}" fill="url(#${grad})"/>` +
    `<g clip-path="url(#${clip})">` +
    `<path d="${halfPath(s, 1)}" fill="${p.dark}" opacity="0.2"/>` +
    patternMarkup(pattern, s, p) +
    `<path d="${barbsPath(s)}" fill="none" stroke="#ffffff" stroke-width="1" stroke-linecap="round" opacity="0.34"/>` +
    `<ellipse cx="${r(xcAt(s, 0.3) - s.half * 0.42)}" cy="${r(yAt(0.3))}" rx="${r(s.half * 0.22)}" ry="${r(s.half * 0.62)}" fill="#ffffff" opacity="0.22" transform="rotate(-8 50 40)"/>` +
    `</g>` +
    `<path d="${shaftPath(s, 0.08, 1)}" fill="none" stroke="#fff3d6" stroke-width="2.3" stroke-linecap="round" opacity="0.95"/>`
  );
}

/** A face-down "mystery" feather: same box, purple with a question mark. */
export function mysteryMarkup(uid: string): string {
  const s = SHAPES.courage;
  const vane = vanePath(s);
  const bx = xcAt(s, 1);
  const quill = `M${r(bx)} ${BASE - 4} Q${r(bx + 1)} ${r((BASE + QUILL) / 2)} ${r(51.5)} ${QUILL}`;
  const grad = `fg-${uid}`;
  return (
    `<defs><linearGradient id="${grad}" x1="0" y1="0" x2="0.2" y2="1"><stop offset="0" stop-color="#b9a2ff"/><stop offset="0.5" stop-color="#7c53f2"/><stop offset="1" stop-color="#4b23c4"/></linearGradient></defs>` +
    `<g transform="translate(0 4)" fill="#1e1046" stroke="#1e1046" stroke-width="9" stroke-linejoin="round" stroke-linecap="round" opacity="0.2"><path d="${vane}"/><path d="${quill}" fill="none"/></g>` +
    `<g fill="#fffaf0" stroke="#fffaf0" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"><path d="${vane}"/><path d="${quill}" fill="none" stroke-width="10"/></g>` +
    `<g fill="#2c1180" stroke="#2c1180" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"><path d="${vane}"/><path d="${quill}" fill="none" stroke-width="5.6"/></g>` +
    `<path d="${quill}" fill="none" stroke="#d9ccff" stroke-width="3" stroke-linecap="round"/>` +
    `<path d="${vane}" fill="url(#${grad})"/>` +
    `<text x="50" y="80" text-anchor="middle" font-size="50" font-weight="800" fill="#ffffff" opacity="0.95">?</text>` +
    `<path d="M27 40 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z M72 86 l1.6 4 4 1.6 -4 1.6 -1.6 4 -1.6 -4 -4 -1.6 4 -1.6z" fill="#fff6b0"/>`
  );
}

/** Faint dashed outline marking an empty space on the branch. Coloured by `currentColor`. */
export function ghostMarkup(): string {
  const s = SHAPES.courage;
  const bx = xcAt(s, 1);
  return (
    `<path d="${vanePath(s)}" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-opacity="0.75" stroke-width="3" stroke-dasharray="7 6" stroke-linejoin="round"/>` +
    `<path d="M${r(bx)} ${BASE - 2} L50.5 ${QUILL}" fill="none" stroke="currentColor" stroke-opacity="0.75" stroke-width="3" stroke-linecap="round"/>`
  );
}

/** The main colour of a feather colour family (for glows and sparkles). */
export function featherTint(color: FeatherType): string {
  return PALETTES[color].base;
}
