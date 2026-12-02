"use client";

// Feather artwork components for Feather Pile. The drawing itself is built
// as SVG markup in src/lib/feather-art.ts; here each design is defined ONCE
// as a <symbol> and stamped wherever it is needed with <use>, so a big pile
// costs almost nothing to render.

import { designOf } from "@/lib/feather-designs";
import { ART_H, ART_W, featherMarkup, ghostMarkup, mysteryMarkup } from "@/lib/feather-art";

const VIEW_BOX = `0 0 ${ART_W} ${ART_H}`;
export const MYSTERY = "m";
export const GHOST = "g";

const cache = new Map<string, string>();
function markupFor(key: string): string {
  let m = cache.get(key);
  if (m === undefined) {
    if (key === MYSTERY) m = mysteryMarkup("fpd-m");
    else if (key === GHOST) m = ghostMarkup();
    else {
      const d = designOf(Number(key));
      m = featherMarkup(d.color, d.pattern, `fpd-${d.id}`);
    }
    cache.set(key, m);
  }
  return m;
}

/**
 * Hidden sprite sheet. Render once near the top of the screen with every
 * design that screen shows. The markup comes only from our own drawing code
 * (constants), never from user input.
 */
export function FeatherDefs({ designs }: { designs: number[] }) {
  const keys = [...new Set(designs.map(String)), MYSTERY, GHOST];
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden focusable="false">
      {keys.map((k) => (
        <symbol key={k} id={`fpd-${k}`} viewBox={VIEW_BOX} dangerouslySetInnerHTML={{ __html: markupFor(k) }} />
      ))}
    </svg>
  );
}

/** One feather. `design` is a design id, or MYSTERY / GHOST. Needs <FeatherDefs> on the page. */
export function Feather({ design, className }: { design: number | typeof MYSTERY | typeof GHOST; className?: string }) {
  return (
    <svg className={className} viewBox={VIEW_BOX} aria-hidden focusable="false">
      <use href={`#fpd-${design}`} />
    </svg>
  );
}
