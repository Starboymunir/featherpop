// Feather designs for Feather Pile.
//
// A design is a COLOUR (the six Ms. Feather Pop feathers) plus a MARKING
// (plain, stripes, dots, eye, white tip, half-dark). 6 × 6 = 36 designs.
// Early levels use one design per colour, so colour alone tells feathers
// apart. Later levels add "twins": two or three designs of the SAME colour
// that differ only by their marking, so children have to look closely —
// the same thing that makes mahjong tiles tricky.
//
// Pure data + helpers (no React), so the level generator can use it.

import type { FeatherType } from "./missions";

export const DESIGN_COLORS = ["courage", "wind", "confidence", "wisdom", "joy", "falcon"] as const satisfies readonly FeatherType[];
export const DESIGN_PATTERNS = ["plain", "bars", "dots", "eye", "tip", "split"] as const;
export type FeatherPattern = (typeof DESIGN_PATTERNS)[number];

export interface FeatherDesign {
  id: number;
  color: FeatherType;
  pattern: FeatherPattern;
}

const P = DESIGN_PATTERNS.length;
export const DESIGN_COUNT = DESIGN_COLORS.length * P;

export function designOf(id: number): FeatherDesign {
  const safe = ((Math.floor(id) % DESIGN_COUNT) + DESIGN_COUNT) % DESIGN_COUNT;
  return { id: safe, color: DESIGN_COLORS[Math.floor(safe / P)], pattern: DESIGN_PATTERNS[safe % P] };
}

const COLOR_WORD: Record<FeatherType, string> = {
  courage: "Pink",
  wind: "Blue",
  confidence: "Purple",
  wisdom: "Green",
  joy: "Yellow",
  falcon: "Orange",
};
const PATTERN_WORD: Record<FeatherPattern, string> = {
  plain: "plain feather",
  bars: "feather with stripes",
  dots: "feather with dots",
  eye: "feather with an eye",
  tip: "feather with a white tip",
  split: "half-dark feather",
};

/** Spoken name for screen readers, e.g. "Pink feather with dots". */
export function designName(id: number): string {
  const d = designOf(id);
  return `${COLOR_WORD[d.color]} ${PATTERN_WORD[d.pattern]}`;
}

function shuffled<T>(items: readonly T[], rng: () => number): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Choose `count` designs for a level. `twins` of them share a colour with
 * another design (0 = every feather a different colour). Twins of one colour
 * are returned next to each other so they sit side by side in the goal row.
 */
export function pickDesigns(count: number, twins: number, rng: () => number): number[] {
  const n = Math.max(1, Math.min(DESIGN_COUNT, Math.floor(count)));
  const colours = Math.max(Math.ceil(n / P), Math.min(DESIGN_COLORS.length, n - Math.max(0, Math.floor(twins))));
  const order = shuffled(DESIGN_COLORS.map((_, i) => i), rng).slice(0, colours);
  const per = order.map(() => 1);
  for (let i = 0; i < n - colours; i++) per[i % colours]++;
  const out: number[] = [];
  order.forEach((c, i) => {
    const patterns = shuffled(DESIGN_PATTERNS.map((_, p) => p), rng).slice(0, per[i]);
    for (const p of patterns) out.push(c * P + p);
  });
  return out;
}
