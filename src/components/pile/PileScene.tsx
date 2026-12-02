// Scenery and small drawn pieces for Feather Pile.
//
// Art direction: a sticker book. The scenery (sky, sun, clouds, hills) is
// flat colour with no outlines so it stays in the background; everything a
// child touches or reads is a "sticker" with a thick outline, like the
// feathers. The colours of each world live in CSS (globals.css, .pile-stage
// [data-world]); this file only draws the shapes.

import type { CSSProperties } from "react";

/** Every five levels is a new "world" with its own sky. The fifth level of a world is the hard one. */
export const WORLDS = [
  { key: "dawn", name: "Sunrise Meadow" },
  { key: "day", name: "Sky High" },
  { key: "sunset", name: "Sunset Ridge" },
  { key: "dusk", name: "Twilight Hills" },
  { key: "night", name: "Starry Night" },
] as const;

export function worldOf(level: number): { number: number; key: (typeof WORLDS)[number]["key"]; name: string } {
  const index = Math.floor((Math.max(1, Math.floor(level)) - 1) / 5);
  const w = WORLDS[index % WORLDS.length];
  return { number: index + 1, key: w.key, name: w.name };
}

const CLOUD = "M18 44 a14 14 0 0 1 4 -27 a20 20 0 0 1 38 -6 a16 16 0 0 1 30 6 a15 15 0 0 1 8 27 z";

// Fixed star positions (% across, % down, size px) — no randomness, so server and client draw the same sky.
const SKY_STARS: [number, number, number][] = [
  [8, 9, 3], [19, 22, 2], [31, 6, 2], [44, 16, 3], [57, 5, 2], [68, 20, 2], [81, 10, 3],
  [92, 25, 2], [13, 38, 2], [37, 33, 2], [62, 36, 3], [87, 41, 2], [25, 47, 2], [74, 50, 2],
];

/** The painted-in-code backdrop: sun with slow rays, drifting clouds, layered hills, night stars. */
export function PileScene() {
  return (
    <div className="pile-scene" aria-hidden>
      <div className="pile-sky-stars">
        {SKY_STARS.map(([x, y, s], i) => (
          <i key={i} style={{ left: `${x}%`, top: `${y}%`, width: s, height: s, animationDelay: `-${((i * 0.37) % 3).toFixed(2)}s` }} />
        ))}
      </div>
      <div className="pile-sun">
        <i className="pile-sun-rays" />
        <i className="pile-sun-disc" />
      </div>
      {["is-a", "is-b", "is-c"].map((c) => (
        <svg key={c} className={`pile-cloud ${c}`} viewBox="0 0 120 50" focusable="false">
          <path d={CLOUD} />
        </svg>
      ))}
      <svg className="pile-hills" viewBox="0 0 360 120" preserveAspectRatio="none" focusable="false">
        <path className="is-far" d="M0 58 C 60 26, 120 28, 180 54 S 300 80, 360 36 V120 H0 Z" />
        <path className="is-mid" d="M0 84 C 50 58, 110 58, 170 80 S 290 102, 360 68 V120 H0 Z" />
        <path className="is-near" d="M0 106 C 70 88, 140 96, 200 105 S 310 96, 360 101 V120 H0 Z" />
      </svg>
    </div>
  );
}

const BARK = "#4a2a10";

/** A little twig with two leaves, used at the ends of branches. */
export function Sprig({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg className={`pile-sprig ${className ?? ""}`} style={style} viewBox="0 0 38 28" aria-hidden focusable="false">
      <path d="M22 27 q-9 -10 -5 -21" stroke={BARK} strokeWidth="3.6" fill="none" strokeLinecap="round" />
      <path d="M17 7 q-14 -2 -15 10 q13 2 15 -10z" fill="#4fc46a" stroke="#1f7a3a" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M18 7 q9 -9 17 -2 q-8 9 -17 2z" fill="#8be884" stroke="#1f7a3a" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * The branch picked feathers perch on. It grows in from the left edge of the
 * screen and tapers to a leafy tip, so it reads as part of a tree, not a log.
 * `top` is where its upper edge sits; the body stretches to `width`.
 */
export function Branch({ top, width }: { top: number; width: number }) {
  return (
    <>
      <svg
        className="pile-branch"
        style={{ top: top - 8, width: width + 8, height: 44 }}
        viewBox="0 0 380 44"
        preserveAspectRatio="none"
        aria-hidden
        focusable="false"
      >
        <path
          d="M-6 8 C 60 4, 130 13, 200 9 S 318 5, 368 10 Q 377 11, 377 14.5 Q 376 18.5, 366 19 C 308 22, 214 26, 132 30 S 30 38, -6 40 Z"
          fill="#a8682f"
          stroke={BARK}
          strokeWidth="2.6"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
        <path d="M0 13 C 60 9, 130 18, 200 14 S 318 10, 364 14" stroke="#dba567" strokeWidth="3.4" strokeLinecap="round" fill="none" opacity="0.95" />
        <path d="M-2 33 C 40 31, 90 28, 132 24.5 S 250 20, 330 17" stroke="#7d4a1d" strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.6" />
        <path
          d="M26 22 q9 3 18 0 M84 25 q10 3 20 -1 M150 20 q9 3 18 1 M226 18 q8 3 17 1 M292 15.5 q7 2 14 0.5"
          stroke="#6b3f1a"
          strokeWidth="1.6"
          fill="none"
          strokeLinecap="round"
          opacity="0.9"
        />
        <ellipse cx="58" cy="27" rx="6" ry="3.6" fill="#6b3f1a" opacity="0.55" />
        <ellipse cx="186" cy="20" rx="4.6" ry="2.8" fill="#6b3f1a" opacity="0.55" />
      </svg>
      <Sprig className="is-tip" style={{ top: top - 22, left: width - 30 }} />
      <Sprig className="is-under" style={{ top: top - 20, left: 2 }} />
    </>
  );
}

/** The thin top branch the nests sit on. It grows in from the right. */
export function NestTwig({ top, width }: { top: number; width: number }) {
  return (
    <>
      <svg
        className="pile-twig"
        style={{ top, width: width + 20, height: 16 }}
        viewBox="0 0 380 16"
        preserveAspectRatio="none"
        aria-hidden
        focusable="false"
      >
        <path d="M388 4 C 310 11, 210 3, 124 9 S 34 7, 14 10" stroke={BARK} strokeWidth="8" strokeLinecap="round" fill="none" />
        <path d="M388 4 C 310 11, 210 3, 124 9 S 34 7, 14 10" stroke="#a8682f" strokeWidth="4.2" strokeLinecap="round" fill="none" />
        <path d="M380 2.6 C 310 9.4, 210 1.6, 124 7.6" stroke="#dba567" strokeWidth="1.3" strokeLinecap="round" fill="none" opacity="0.9" />
      </svg>
      <Sprig className="is-twig" style={{ top: top - 17, left: 0 }} />
    </>
  );
}

/** A woven nest in two layers, so a feather can stand inside it: back rim, (feather), front bowl. */
export function NestBack() {
  return (
    <svg className="pile-nest is-back" viewBox="0 0 60 26" aria-hidden focusable="false">
      <ellipse cx="30" cy="9" rx="26" ry="6.6" fill="#5a3413" stroke={BARK} strokeWidth="2" />
    </svg>
  );
}
export function NestFront() {
  return (
    <svg className="pile-nest is-front" viewBox="0 0 60 26" aria-hidden focusable="false">
      <path d="M2 10 l-4 -4 M58 10 l4 -5 M4 14 l-6 1 M56 15 l6 0" stroke="#8a5a26" strokeWidth="2" strokeLinecap="round" fill="none" />
      <path
        d="M3 9 C 3 20, 14 25, 30 25 S 57 20, 57 9 C 48 15.5, 12 15.5, 3 9 Z"
        fill="#bd8442"
        stroke={BARK}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M9 14 l9 7 M17 13.5 l-5 8 M25 15.5 l10 7 M34 15 l-7 8.5 M42 14.5 l8 6 M50 13 l-6 8"
        stroke="#7a4b1c"
        strokeWidth="1.5"
        strokeLinecap="round"
        fill="none"
      />
      <path d="M8 17.5 q7 4 14 4.5 M37 22 q8 -1 13 -5.5" stroke="#f0c98a" strokeWidth="1.5" strokeLinecap="round" fill="none" />
    </svg>
  );
}

/** "Tap this one" — a chunky bouncing arrow above the hinted feather. */
export function HintArrow() {
  return (
    <svg className="pile-hint-arrow" viewBox="-22 -22 44 46" aria-hidden focusable="false">
      <path
        d="M-8 -18 h16 v14 h10 l-18 22 l-18 -22 h10 z"
        fill="#ffd14a"
        stroke="#2a1466"
        strokeWidth="3.4"
        strokeLinejoin="round"
      />
      <path d="M-3.5 -13 v8" stroke="#fff6c4" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** The magic-word bunting string: a gentle curve the letter flags hang from. */
export function BuntingString() {
  return (
    <svg className="pile-word-string" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden focusable="false">
      <path d="M0 1 Q50 9 100 1" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
/** How far (px) the i-th of n flags hangs below the top of the string, following the same curve. */
export function buntingSag(i: number, n: number): number {
  const t = (i + 0.5) / Math.max(1, n);
  return 16 * t * (1 - t);
}
