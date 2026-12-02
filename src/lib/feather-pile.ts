// Feather Pile — the level-based upgrade of Feather Match (prototype).
//
// A layered pile of feathers. Tap a feather that isn't covered and it hops
// onto the branch (BRANCH_SIZE spaces). Three of the same DESIGN (colour +
// marking, see feather-designs.ts) fly home. Clear the whole pile to win;
// fill the branch without making a three and you lose.
//
// Pure logic only (no React, no server) so the rules can be unit-checked and
// the server action can price a level. Levels are generated from the level
// number with a seeded RNG, so they never run out and every pile is solvable.

import { pickDesigns } from "@/lib/feather-designs";

export const BRANCH_SIZE = 7;
/** A feather is an upright 2 × 3 cell; the pile area is 12 × 12 of the same units. */
export const TILE_W = 2;
export const TILE_H = 3;
export const BOARD_W = 12;
export const BOARD_H = 12;

export interface PileLevelConfig {
  level: number;
  triples: number; // number of threes to clear (tiles = triples × 3)
  kinds: number; // distinct feather designs
  twins: number; // how many of those share a colour with another (look-alikes that differ only by marking)
  layers: number; // depth of the pile
  open: number; // how many threes are "in flight" in the guaranteed solution (1 easy … 3 tight)
  mystery: boolean; // covered feathers stay face-down until they are uncovered
  hard: boolean; // every 5th level: bigger pile, tighter, double reward
  /** Share of games a simple "sensible child" player should win (see estimateWinRate). */
  target: [number, number];
}

/**
 * The difficulty curve. Tuned for children: with 3 colours the branch can
 * never fill up (2+2+2 = 6 < 7), so levels 1–3 are a no-lose tutorial; the
 * fourth colour introduces the risk; later levels grow the pile and add
 * colours slowly, and from level 6 some feathers share a colour and differ
 * only by their marking. Every 5th level is a "hard" level.
 */
export function pileLevelConfig(level: number): PileLevelConfig {
  const n = Math.max(1, Math.floor(level));
  const hard = n % 5 === 0;
  const kinds = Math.min(6, (n <= 3 ? 3 : n <= 11 ? 4 : 5) + (hard && n >= 10 ? 1 : 0));
  // Look-alikes arrive at level 6 and build up slowly; hard levels add one more.
  const twins = (n <= 5 ? 0 : n <= 11 ? 1 : n <= 19 ? 2 : 3) + (hard && n >= 10 ? 1 : 0);
  return {
    level: n,
    triples: Math.min(18, 3 + Math.floor((n - 1) * 0.6) + (hard ? 2 : 0)),
    kinds,
    twins: Math.min(twins, kinds - 2),
    layers: n <= 1 ? 1 : n <= 5 ? 2 : n <= 14 ? 3 : 4,
    open: n <= 5 ? 1 : n <= 19 ? 2 : 3,
    mystery: n >= 8,
    hard,
    target: hard ? [0.55, 0.75] : n <= 8 ? [0.85, 1] : [0.72, 0.92],
  };
}

/** Feathers earned for the FIRST clear of a level. */
export function pileReward(level: number): number {
  const base = Math.min(5, 1 + Math.floor((Math.max(1, level) - 1) / 5));
  return level % 5 === 0 ? base * 2 : base;
}

/** 3 stars = no helpers used; each Undo or Shuffle costs a star (never below 1). */
export function pileStars(helpersUsed: number): 1 | 2 | 3 {
  return helpersUsed <= 0 ? 3 : helpersUsed === 1 ? 2 : 1;
}

export const PILE_UNDOS = 2;
export const PILE_SHUFFLES = 2;

// ---------------------------------------------------------------------------
// Board

export type TilePhase = "pile" | "branch" | "nest" | "gone";

export interface PileTile {
  id: number;
  kind: number; // design id (feather-designs.ts)
  x: number; // left edge, 0…BOARD_W-TILE_W
  y: number; // top edge, 0…BOARD_H-TILE_H
  z: number; // layer, 0 = bottom
  rot: number; // degrees, cosmetic
  mystery: boolean;
  phase: TilePhase;
  matched: boolean; // part of a completed three, waiting to fly
}

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Pos = { x: number; y: number; z: number };

const covers = (upper: Pos, lower: Pos) =>
  upper.z > lower.z && Math.abs(upper.x - lower.x) < TILE_W && Math.abs(upper.y - lower.y) < TILE_H;

/** A pile tile is free when nothing still in the pile lies on top of it. */
export function isFree(tile: PileTile, tiles: PileTile[]): boolean {
  if (tile.phase !== "pile") return false;
  return !tiles.some((u) => u.phase === "pile" && covers(u, tile));
}

/** Layered positions: a compact blob per layer, upper layers offset by half a tile. */
function layoutPositions(rng: () => number, count: number, layers: number): Pos[] {
  const cx = (BOARD_W - TILE_W) / 2;
  const cy = (BOARD_H - TILE_H) / 2;
  const cellsFor = (z: number): Pos[] => {
    // Odd layers sit half a feather across and down, between the feathers below.
    const ox = z % 2 ? TILE_W / 2 : 0;
    const oy = z % 2 ? TILE_H / 2 : 0;
    const cells: Pos[] = [];
    for (let x = ox; x <= BOARD_W - TILE_W - ox; x += TILE_W)
      for (let y = oy; y <= BOARD_H - TILE_H - oy; y += TILE_H) cells.push({ x, y, z });
    return cells;
  };
  // Bottom-heavy split of the tiles across layers.
  const weights = Array.from({ length: layers }, (_, z) => layers + 1 - z);
  const totalW = weights.reduce((s, w) => s + w, 0);
  const per = weights.map((w) => Math.floor((count * w) / totalW));
  let left = count - per.reduce((s, n) => s + n, 0);
  for (let z = 0; left > 0; z = (z + 1) % layers) {
    per[z]++;
    left--;
  }
  const out: Pos[] = [];
  let carry = 0;
  for (let z = 0; z < layers; z++) {
    const cells = cellsFor(z)
      // Feathers are tall, so favour spreading sideways: the pile ends up wider than it is tall.
      .map((c) => ({ c, d: Math.hypot(c.x - cx, (c.y - cy) * 2) + rng() * 1.6 }))
      .sort((a, b) => a.d - b.d)
      .map((e) => e.c);
    const want = per[z] + carry;
    const take = Math.min(want, cells.length);
    carry = want - take;
    out.push(...cells.slice(0, take));
  }
  return out;
}

/**
 * Build one candidate pile. Colours are assigned by simulating a full clear:
 * we take free feathers one at a time, keeping at most `open` threes in
 * progress, and colour each feather as it is taken. That simulated order is
 * a real solution needing at most 2×open+1 branch spaces (≤ 7), so every
 * pile can be won.
 */
export function buildPile(config: PileLevelConfig, kinds: number[], open: number, seed: number): PileTile[] {
  const rng = mulberry(seed);
  const positions = layoutPositions(rng, config.triples * 3, config.layers);

  const kindOf = new Map<Pos, number>();
  const remaining = new Set(positions);
  const used: Record<number, number> = {};
  const inFlight: { kind: number; need: number }[] = [];
  let toOpen = config.triples;

  const openNew = () => {
    const busy = new Set(inFlight.map((o) => o.kind));
    const pool = kinds.filter((k) => !busy.has(k));
    const from = pool.length ? pool : kinds;
    const least = Math.min(...from.map((k) => used[k] ?? 0));
    const pick = from.filter((k) => (used[k] ?? 0) === least);
    const kind = pick[Math.floor(rng() * pick.length)];
    used[kind] = (used[kind] ?? 0) + 1;
    inFlight.push({ kind, need: 3 });
    toOpen--;
  };

  while (remaining.size) {
    const rem = [...remaining];
    const free = rem.filter((p) => !rem.some((u) => covers(u, p)));
    const tile = free[Math.floor(rng() * free.length)];
    if (toOpen > 0 && (!inFlight.length || (inFlight.length < open && rng() < 0.6))) openNew();
    const slot = inFlight[Math.floor(rng() * inFlight.length)];
    kindOf.set(tile, slot.kind);
    if (--slot.need === 0) inFlight.splice(inFlight.indexOf(slot), 1);
    remaining.delete(tile);
  }

  const tiles: PileTile[] = positions.map((p, id) => ({
    id,
    kind: kindOf.get(p)!,
    x: p.x,
    y: p.y,
    z: p.z,
    rot: Math.round((rng() - 0.5) * 16),
    mystery: false,
    phase: "pile",
    matched: false,
  }));
  if (config.mystery) {
    for (const t of tiles) if (!isFree(t, tiles) && rng() < 0.4) t.mystery = true;
  }
  return tiles;
}

/** Each tile's design as a small index (0…k-1), for the fast simulators below. */
function kindIndex(tiles: PileTile[]): { kind: number[]; count: number } {
  const ids: number[] = [];
  const kind = tiles.map((t) => {
    let i = ids.indexOf(t.kind);
    if (i < 0) i = ids.push(t.kind) - 1;
    return i;
  });
  return { kind, count: ids.length };
}

/**
 * How often a simple player wins this pile: they tap a free feather whose
 * colour is already on the branch when there is one, otherwise any free
 * feather. No planning ahead. Used to pick fair levels, so a real child
 * (who also has Undo, Shuffle and hints) does at least this well.
 */
export function estimateWinRate(tiles: PileTile[], games = 80, seed = 1): number {
  const n = tiles.length;
  const { kind, count: kindCount } = kindIndex(tiles);
  const under: number[][] = tiles.map((u) => tiles.flatMap((t, j) => (covers(u, t) ? [j] : [])));
  const coverCount = tiles.map((t) => tiles.filter((u) => covers(u, t)).length);
  const rng = mulberry(seed);
  let wins = 0;
  for (let g = 0; g < games; g++) {
    const cover = coverCount.slice();
    const inPile = new Array<boolean>(n).fill(true);
    const held = new Array<number>(kindCount).fill(0);
    let load = 0;
    let left = n;
    while (left > 0) {
      const free: number[] = [];
      const good: number[] = [];
      for (let i = 0; i < n; i++) {
        if (!inPile[i] || cover[i] > 0) continue;
        free.push(i);
        if (held[kind[i]] > 0) good.push(i);
      }
      const pool = good.length ? good : free;
      const pick = pool[Math.floor(rng() * pool.length)];
      inPile[pick] = false;
      left--;
      for (const j of under[pick]) cover[j]--;
      if (++held[kind[pick]] === 3) {
        held[kind[pick]] = 0;
        load -= 2;
      } else if (++load >= BRANCH_SIZE) break;
    }
    if (left === 0) wins++;
  }
  return wins / games;
}

const CANDIDATES = 8;

/**
 * Build the level. Individual random piles vary a lot in difficulty, so we
 * build a few candidates (same seeds for everyone → same level for
 * everyone) and keep the first whose estimated win rate is inside the
 * level's target band, else the closest. Retries (`attempt` > 0) get a
 * fresh layout and an easier target, so nobody stays stuck on a level.
 */
export function generatePile(
  level: number,
  attempt = 0,
): { config: PileLevelConfig; kinds: number[]; tiles: PileTile[]; winRate: number } {
  const config = pileLevelConfig(level);
  // Lost twice already? Drop a design and a look-alike as well — the biggest single easing.
  const build: PileLevelConfig =
    attempt >= 2 ? { ...config, kinds: Math.max(4, config.kinds - 1), twins: Math.max(0, config.twins - 1) } : config;
  // The designs belong to the level (not to a candidate), so a level always looks the same.
  const kinds = pickDesigns(build.kinds, build.twins, mulberry(config.level * 2654435761 + attempt * 40503 + 7));
  const ease = Math.min(attempt, 3) * 0.08;
  const lo = Math.min(0.9, config.target[0] + ease);
  const hi = Math.min(1, config.target[1] + ease);
  let best: { tiles: PileTile[]; winRate: number; miss: number } | null = null;
  for (let c = 0; c < CANDIDATES; c++) {
    // Later candidates loosen the solution (fewer threes in flight) to make hitting the band likelier.
    const open = Math.max(1, config.open - Math.floor(c / 3));
    const seed = config.level * 7919 + attempt * 104729 + c * 15485863 + 17;
    const tiles = buildPile(build, kinds, open, seed);
    const winRate = estimateWinRate(tiles, 80, seed ^ 0x9e3779b9);
    const miss = winRate < lo ? lo - winRate : winRate > hi ? winRate - hi : 0;
    if (!best || miss < best.miss) best = { tiles, winRate, miss };
    if (miss === 0) break;
  }
  return { config, kinds, tiles: best!.tiles, winRate: best!.winRate };
}

// ---------------------------------------------------------------------------
// Game state (pure reducer)

export interface PileState {
  level: number;
  attempt: number;
  config: PileLevelConfig;
  kinds: number[]; // design ids in this level
  tiles: PileTile[];
  /** Tile ids on the branch in display order (includes matched ones until they fly). */
  branch: number[];
  collected: Record<number, number>; // by design id
  totals: Record<number, number>;
  status: "playing" | "won" | "lost";
  peakBranch: number;
  lastPicked: number | null;
  undoLeft: number;
  shuffleLeft: number;
  moves: number;
}

export type PileAction =
  | { type: "pick"; id: number }
  | { type: "fly"; ids: number[] } // matched three leaves the branch for the nest
  | { type: "land"; ids: number[] } // …and arrives
  | { type: "undo" }
  | { type: "shuffle" };

export function startPile(level: number, attempt = 0): PileState {
  const { config, kinds, tiles } = generatePile(level, attempt);
  const totals: Record<number, number> = {};
  for (const t of tiles) totals[t.kind] = (totals[t.kind] ?? 0) + 1;
  return {
    level: config.level,
    attempt,
    config,
    kinds,
    tiles,
    branch: [],
    collected: {},
    totals,
    status: "playing",
    peakBranch: 0,
    lastPicked: null,
    undoLeft: PILE_UNDOS,
    shuffleLeft: PILE_SHUFFLES,
    moves: 0,
  };
}

const byId = (s: PileState, id: number) => s.tiles.find((t) => t.id === id)!;

/** Feathers actually occupying the branch (matched ones are already leaving). */
export function branchLoad(s: PileState): number {
  return s.branch.filter((id) => !byId(s, id).matched).length;
}

export function pileStep(s: PileState, a: PileAction): PileState {
  switch (a.type) {
    case "pick": {
      if (s.status !== "playing") return s;
      const tile = s.tiles.find((t) => t.id === a.id);
      if (!tile || !isFree(tile, s.tiles) || branchLoad(s) >= BRANCH_SIZE) return s;

      // Slot it next to its own colour so threes sit together.
      const branch = s.branch.slice();
      let at = -1;
      branch.forEach((id, i) => {
        const b = byId(s, id);
        if (!b.matched && b.kind === tile.kind) at = i;
      });
      branch.splice(at === -1 ? branch.length : at + 1, 0, tile.id);

      let tiles = s.tiles.map((t) => (t.id === tile.id ? { ...t, phase: "branch" as const, mystery: false } : t));
      const same = branch.filter((id) => {
        const b = tiles.find((t) => t.id === id)!;
        return !b.matched && b.kind === tile.kind;
      });
      const madeThree = same.length >= 3;
      if (madeThree) {
        const three = new Set(same.slice(0, 3));
        tiles = tiles.map((t) => (three.has(t.id) ? { ...t, matched: true } : t));
      }
      const next: PileState = { ...s, tiles, branch, lastPicked: madeThree ? null : tile.id, moves: s.moves + 1 };
      const load = branchLoad(next);
      next.peakBranch = Math.max(s.peakBranch, madeThree ? load + 3 : load);
      if (load >= BRANCH_SIZE) next.status = "lost";
      return next;
    }
    case "fly": {
      const ids = new Set(a.ids);
      return {
        ...s,
        branch: s.branch.filter((id) => !ids.has(id)),
        tiles: s.tiles.map((t) => (ids.has(t.id) ? { ...t, phase: "nest" as const } : t)),
      };
    }
    case "land": {
      const ids = new Set(a.ids);
      const tiles = s.tiles.map((t) => (ids.has(t.id) ? { ...t, phase: "gone" as const } : t));
      const collected = { ...s.collected };
      for (const t of s.tiles) if (ids.has(t.id)) collected[t.kind] = (collected[t.kind] ?? 0) + 1;
      const won = tiles.every((t) => t.phase === "gone");
      return { ...s, tiles, collected, status: won ? "won" : s.status };
    }
    case "undo": {
      // Also allowed right after the branch filled up — it takes the last feather back.
      if (s.status === "won" || s.undoLeft <= 0 || s.lastPicked === null) return s;
      const id = s.lastPicked;
      const tile = byId(s, id);
      if (tile.phase !== "branch" || tile.matched) return s;
      return {
        ...s,
        status: "playing",
        branch: s.branch.filter((b) => b !== id),
        tiles: s.tiles.map((t) => (t.id === id ? { ...t, phase: "pile" as const } : t)),
        lastPicked: null,
        undoLeft: s.undoLeft - 1,
      };
    }
    case "shuffle": {
      if (s.status !== "playing" || s.shuffleLeft <= 0) return s;
      const pile = s.tiles.filter((t) => t.phase === "pile");
      if (pile.length < 2) return s;
      // Re-deal the colours still in the pile. Try a few deals and keep the
      // first that can still be won, so Shuffle is always a real rescue.
      // Seeded from the position, so the reducer stays pure.
      const seed = s.level * 7919 + s.attempt * 104729 + s.moves * 131 + s.shuffleLeft * 17;
      let dealt: PileState | null = null;
      for (let attempt = 0; attempt < 6; attempt++) {
        const rng = mulberry(seed + attempt * 15485863);
        const kinds = pile.map((t) => t.kind);
        for (let i = kinds.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
        }
        const newKind = new Map(pile.map((t, i) => [t.id, kinds[i]]));
        const candidate: PileState = {
          ...s,
          tiles: s.tiles.map((t) => (newKind.has(t.id) ? { ...t, kind: newKind.get(t.id)!, mystery: false } : t)),
          shuffleLeft: s.shuffleLeft - 1,
          lastPicked: null,
        };
        if (!dealt) dealt = candidate;
        if (solvePile(candidate, 6000)) {
          dealt = candidate;
          break;
        }
      }
      return dealt ?? s;
    }
  }
}

/**
 * Search for a full winning order from the current position (depth-first,
 * most promising taps first, bounded by `budget` positions). Returns the
 * winning taps in order, or null if none was found in the budget — which
 * also happens when the position can no longer be won.
 */
export function solvePile(s: PileState, budget = 20_000): number[] | null {
  const pile = s.tiles.filter((t) => t.phase === "pile");
  const n = pile.length;
  if (!n) return [];
  const ids = s.kinds;
  const kind = pile.map((t) => ids.indexOf(t.kind));
  const under: number[][] = pile.map((u) => pile.flatMap((t, j) => (covers(u, t) ? [j] : [])));
  const cover = pile.map((t) => pile.filter((u) => covers(u, t)).length);
  const inPile = new Array<boolean>(n).fill(true);
  const held = new Array<number>(ids.length).fill(0);
  let load = 0;
  for (const id of s.branch) {
    const b = byId(s, id);
    if (b.matched) continue;
    held[ids.indexOf(b.kind)]++;
    load++;
  }
  // What is on the branch is fixed by which feathers have left the pile, so
  // the set of remaining feathers identifies a position.
  const seen = new Set<string>();
  let lo = 0;
  let hi = 0;
  const flip = (i: number) => {
    if (i < 30) lo ^= 1 << i;
    else hi ^= 1 << (i - 30);
  };
  const path: number[] = [];
  let nodes = 0;

  const dfs = (left: number): boolean => {
    if (left === 0) return true;
    if (++nodes > budget) return false;
    const key = `${lo}:${hi}`;
    if (seen.has(key)) return false;
    seen.add(key);
    const free: number[] = [];
    const freeOfKind = new Array<number>(ids.length).fill(0);
    for (let i = 0; i < n; i++) {
      if (inPile[i] && cover[i] === 0) {
        free.push(i);
        freeOfKind[kind[i]]++;
      }
    }
    // Finish threes first, then colours that can be finished from what is showing.
    free.sort((a, b) => {
      const sa = held[kind[a]] * 10 + Math.min(3, freeOfKind[kind[a]]);
      const sb = held[kind[b]] * 10 + Math.min(3, freeOfKind[kind[b]]);
      return sb - sa;
    });
    for (const i of free) {
      const k = kind[i];
      const completes = held[k] === 2;
      if (!completes && load + 1 >= BRANCH_SIZE) continue; // would fill the branch
      inPile[i] = false;
      flip(i);
      for (const j of under[i]) cover[j]--;
      if (completes) {
        held[k] = 0;
        load -= 2;
      } else {
        held[k]++;
        load++;
      }
      path.push(pile[i].id);
      if (dfs(left - 1)) return true;
      path.pop();
      if (completes) {
        held[k] = 2;
        load += 2;
      } else {
        held[k]--;
        load--;
      }
      for (const j of under[i]) cover[j]++;
      flip(i);
      inPile[i] = true;
      if (nodes > budget) return false;
    }
    return false;
  };

  return dfs(n) ? path.slice() : null;
}

/**
 * The next tap to suggest. Uses a real solution when one is found, so
 * following the hints wins; otherwise falls back to the obvious move
 * (finish or extend a colour already on the branch).
 */
export function pileHint(s: PileState): number | null {
  if (s.status !== "playing") return null;
  const free = s.tiles.filter((t) => isFree(t, s.tiles));
  if (!free.length) return null;
  const solution = solvePile(s);
  if (solution?.length) return solution[0];
  const onBranch: Record<number, number> = {};
  for (const id of s.branch) {
    const b = byId(s, id);
    if (!b.matched) onBranch[b.kind] = (onBranch[b.kind] ?? 0) + 1;
  }
  const best = free
    .map((t) => ({ t, score: (onBranch[t.kind] ?? 0) * 10 + free.filter((f) => f.kind === t.kind).length }))
    .sort((a, b) => b.score - a.score)[0];
  return best.t.id;
}
