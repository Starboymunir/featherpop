// Feather Run — the rules of the runner, with no drawing code in it.
//
// The explorer runs forward along three lanes. The world comes towards her:
// everything has a `z` (how far ahead it is) that shrinks as she runs.
//   - rocks and spider webs block a lane: go around
//   - logs: jump over            - branch arches: slide under
//   - feathers: collect          - letters: collect in order to spell a word
//   - a wind gust: she flies on her wings for a few seconds
// A bump costs one of three hearts (with a moment of safety after it), so a
// young child is not out on the first mistake.
//
// Kept free of three.js and the browser so it can be tested on its own, and
// so the same rules can drive a self-playing preview.

export const LANE_WIDTH = 1.55;
export const GRAVITY = 36;
export const JUMP_SPEED = 12.6;
export const SLIDE_TIME = 0.72;
export const FLY_TIME = 6.5;
export const FLY_HEIGHT = 5.2;
export const START_SPEED = 11;
export const MAX_SPEED = 25;
/** Speed gained per second of running. */
export const ACCEL = 0.16;
export const HEARTS = 3;
/** Seconds of safety (she blinks) after a bump. */
export const SAFE_TIME = 1.6;
/** How far ahead the track is filled in. */
export const SPAWN_AHEAD = 150;
export const WORD_BONUS = 10;

/** Words from her story: the wind whistle, Pip's brave hops, the gold feather, and the forest the trail runs through. */
export const WORDS = ["WIND", "HOP", "LEAF", "PIP", "WING", "NEST", "SKY", "VINE", "BRAVE", "GOLD", "SONG", "TREE", "CLOUD", "FEATHER"];

export type ObstacleKind = "rock" | "web" | "log" | "arch";
export type Lane = -1 | 0 | 1;
export type Move = "left" | "right" | "jump" | "slide";
export type Hint = "dodge" | "jump" | "slide";

export interface Obstacle {
  id: number;
  row: number;
  kind: ObstacleKind;
  lane: Lane;
  z: number;
  /** She bumped into it (the drawing knocks it away). */
  hit?: boolean;
  /** It is behind her now. */
  passed?: boolean;
  /** One of the first three: the screen shows how to get past it. */
  hint?: Hint;
}

export interface Pickup {
  id: number;
  kind: "feather" | "letter" | "wind";
  lane: Lane;
  z: number;
  y: number;
  letter?: string;
  taken?: boolean;
}

export type RunnerEvent =
  | { type: "jump" | "slide" | "land" | "lane" | "windEnd" | "over" }
  | { type: "feather"; id: number }
  | { type: "letter"; id: number; letter: string }
  | { type: "word"; word: string }
  | { type: "wind"; id: number }
  /** `soft`: one of the three teaching obstacles — a bump there costs no heart. */
  | { type: "hit"; id: number; kind: ObstacleKind; soft: boolean };

export interface RunnerState {
  phase: "ready" | "running" | "over";
  time: number;
  distance: number;
  speed: number;
  lane: Lane;
  /** Sideways position, easing towards the lane. */
  x: number;
  y: number;
  vy: number;
  sliding: number;
  flying: number;
  safe: number;
  slow: number;
  hearts: number;
  feathers: number;
  word: string;
  lettersGot: number;
  wordsDone: string[];
  obstacles: Obstacle[];
  pickups: Pickup[];
  /** What just happened, for sounds and effects. The caller empties it. */
  events: RunnerEvent[];
  // -- internal --
  teach: boolean;
  seed: number;
  nextId: number;
  rows: number;
  nextRowZ: number;
  lastWind: number;
  jumpBuffer: number;
  slideQueued: boolean;
}

export function createRunner(seed = 1, opts: { teach?: boolean } = {}): RunnerState {
  return {
    phase: "ready",
    time: 0,
    distance: 0,
    speed: START_SPEED,
    lane: 0,
    x: 0,
    y: 0,
    vy: 0,
    sliding: 0,
    flying: 0,
    safe: 0,
    slow: 0,
    hearts: HEARTS,
    feathers: 0,
    word: WORDS[0],
    lettersGot: 0,
    wordsDone: [],
    obstacles: [],
    pickups: [],
    events: [],
    teach: opts.teach ?? true,
    seed: seed >>> 0 || 1,
    nextId: 1,
    rows: 0,
    nextRowZ: 46,
    lastWind: 0,
    jumpBuffer: 0,
    slideQueued: false,
  };
}

export function startRun(s: RunnerState): void {
  if (s.phase === "ready") s.phase = "running";
}

/** Seeded random number in [0, 1), so a run can be replayed exactly. */
function rand(s: RunnerState): number {
  s.seed = (s.seed + 0x6d2b79f5) >>> 0;
  let t = s.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T>(s: RunnerState, list: readonly T[]): T => list[Math.floor(rand(s) * list.length)];

const LANES: Lane[] = [-1, 0, 1];
const laneX = (lane: number) => lane * LANE_WIDTH;
/** 0 at the start of a run, 1 at top speed. */
const difficulty = (s: RunnerState) => (s.speed - START_SPEED) / (MAX_SPEED - START_SPEED);
const onGround = (s: RunnerState) => s.y <= 0.001 && s.flying <= 0;

// ---------------------------------------------------------------------------
// Controls

export function press(s: RunnerState, move: Move): void {
  if (s.phase !== "running") return;
  if (move === "left" || move === "right") {
    const next = s.lane + (move === "left" ? -1 : 1);
    if (next < -1 || next > 1) return;
    s.lane = next as Lane;
    s.events.push({ type: "lane" });
    return;
  }
  if (s.flying > 0) return; // on her wings: nothing to jump or duck
  if (move === "jump") {
    if (onGround(s)) doJump(s);
    else s.jumpBuffer = 0.14; // pressed a touch early: jump as she lands
    return;
  }
  // slide
  if (onGround(s)) doSlide(s);
  else {
    s.vy = Math.min(s.vy, -18); // in the air: drop fast, then slide
    s.slideQueued = true;
  }
}

function doJump(s: RunnerState): void {
  s.vy = JUMP_SPEED;
  s.y = 0.002;
  s.sliding = 0;
  s.jumpBuffer = 0;
  s.events.push({ type: "jump" });
}
function doSlide(s: RunnerState): void {
  s.sliding = SLIDE_TIME;
  s.slideQueued = false;
  s.events.push({ type: "slide" });
}

// ---------------------------------------------------------------------------
// Filling in the track ahead

type Cell = ObstacleKind | null;

/** A row is three cells, one per lane. Never three blockers: there is always a way past. */
function chooseRow(s: RunnerState): { cells: Cell[]; hint?: Hint } {
  // The first three rows teach one move each.
  if (s.teach && s.rows < 3) {
    if (s.rows === 0) return { cells: [null, "rock", null], hint: "dodge" };
    if (s.rows === 1) return { cells: ["log", "log", "log"], hint: "jump" };
    return { cells: ["arch", "arch", "arch"], hint: "slide" };
  }
  const t = difficulty(s);
  const blocker = (): ObstacleKind => (rand(s) < 0.35 ? "web" : "rock");
  const shuffled = (cells: Cell[]): Cell[] => {
    const out = cells.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rand(s) * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  const options: [number, () => Cell[]][] = [
    [3 - 2 * t, () => shuffled([blocker(), null, null])],
    [1 + 2 * t, () => shuffled([blocker(), blocker(), null])],
    [1.5, () => ["log", "log", "log"]],
    [1.2, () => ["arch", "arch", "arch"]],
    [0.5 + 1.5 * t, () => shuffled([blocker(), "log", "log"])],
    [0.4 + 1.2 * t, () => shuffled([blocker(), "arch", "arch"])],
    [1.2 * t, () => shuffled([blocker(), "log", "arch"])],
    [0.6, () => shuffled(["log", null, null])],
  ];
  const total = options.reduce((n, [w]) => n + w, 0);
  let r = rand(s) * total;
  for (const [w, make] of options) {
    r -= w;
    if (r <= 0) return { cells: make() };
  }
  return { cells: options[0][1]() };
}

/** The lane the feather trail leads through: an open lane if there is one, else a log, else an arch. */
function easiestLane(s: RunnerState, cells: Cell[]): Lane {
  for (const want of [null, "log", "arch"] as Cell[]) {
    const lanes = LANES.filter((_, i) => cells[i] === want);
    if (lanes.length) return pick(s, lanes);
  }
  return 0;
}

function addPickup(s: RunnerState, kind: Pickup["kind"], lane: Lane, z: number, y: number, letter?: string): void {
  s.pickups.push({ id: s.nextId++, kind, lane, z, y, letter });
}

function spawnRow(s: RunnerState): void {
  const z = s.nextRowZ;
  const { cells, hint } = chooseRow(s);
  const row = s.rows++;
  cells.forEach((kind, i) => {
    if (kind) s.obstacles.push({ id: s.nextId++, row, kind, lane: LANES[i], z, hint });
  });

  // A trail of feathers through the easiest lane, shaped to the move it needs.
  const lane = easiestLane(s, cells);
  const cell = cells[lane + 1];
  const wantLetter = row % 4 === 2 && !s.pickups.some((p) => p.kind === "letter" && !p.taken);
  const wantWind =
    !wantLetter && s.flying <= 0 && s.time > 18 && s.time - s.lastWind > 34 && rand(s) < 0.5 &&
    !s.pickups.some((p) => p.kind === "wind" && !p.taken);
  const special = (zAt: number, y: number): boolean => {
    if (wantLetter) addPickup(s, "letter", lane, zAt, y, s.word[s.lettersGot]);
    else if (wantWind) {
      addPickup(s, "wind", lane, zAt, y);
      s.lastWind = s.time;
    } else return false;
    return true;
  };
  if (cell === "log") {
    // An arc over the log, as long as the jump is at this speed.
    const reach = s.speed * 0.3;
    [-1, -0.5, 0, 0.5, 1].forEach((k) => {
      const y = 1.0 + 1.7 * (1 - k * k);
      if (k === 0 && special(z, y + 0.1)) return;
      addPickup(s, "feather", lane, z + k * reach, y);
    });
  } else if (cell === "arch") {
    [-1.6, 0, 1.6].forEach((dz) => {
      if (dz === 0 && special(z, 0.7)) return;
      addPickup(s, "feather", lane, z + dz, 0.55);
    });
  } else if (wantLetter || wantWind || rand(s) < 0.75) {
    [-9, -6.8, -4.6, -2.4, 0].forEach((dz) => {
      if (dz === -4.6 && special(z + dz, 1.15)) return;
      addPickup(s, "feather", lane, z + dz, 1.0);
    });
  }

  // Faster running needs more room between rows to stay fair.
  const t = difficulty(s);
  const seconds = (s.teach && row < 3 ? 2.1 : 1.3 - 0.5 * t) + rand(s) * 0.35;
  s.nextRowZ = z + Math.max(13, s.speed * seconds);
}

/** While she flies: a ribbon of feathers in the sky, weaving across the lanes. */
function spawnSkyFeathers(s: RunnerState): void {
  const length = s.speed * FLY_TIME * 0.82;
  const count = Math.floor(length / 3.4);
  let lane = s.lane as number;
  for (let i = 0; i < count; i++) {
    if (i % 4 === 3) lane = Math.max(-1, Math.min(1, lane + (rand(s) < 0.5 ? -1 : 1)));
    addPickup(s, "feather", lane as Lane, 9 + i * 3.4, FLY_HEIGHT + 0.9);
  }
}

// ---------------------------------------------------------------------------
// One step of time

export function step(s: RunnerState, dt: number): void {
  if (s.phase !== "running") return;
  dt = Math.min(dt, 0.05); // a long frame must not let her skip through things
  s.time += dt;
  s.speed = Math.min(MAX_SPEED, START_SPEED + ACCEL * s.time);
  s.slow = Math.max(0, s.slow - dt);
  s.safe = Math.max(0, s.safe - dt);
  const move = s.speed * (s.slow > 0 ? 0.55 : 1) * dt;
  s.distance += move;

  // Sideways: ease into the lane.
  const tx = laneX(s.lane);
  const dx = tx - s.x;
  const maxStep = LANE_WIDTH * 7.7 * dt; // about an eighth of a second per lane
  s.x = Math.abs(dx) <= maxStep ? tx : s.x + Math.sign(dx) * maxStep;

  // Up and down.
  if (s.flying > 0) {
    s.flying -= dt;
    s.y += (FLY_HEIGHT - s.y) * Math.min(1, dt * 5);
    s.vy = 0;
    if (s.flying <= 0) {
      s.flying = 0;
      s.safe = Math.max(s.safe, 1.3); // time to land before anything can bump her
      s.events.push({ type: "windEnd" });
    }
  } else if (s.y > 0 || s.vy > 0) {
    s.vy -= GRAVITY * dt;
    s.y += s.vy * dt;
    if (s.y <= 0) {
      s.y = 0;
      s.vy = 0;
      s.events.push({ type: "land" });
      if (s.slideQueued) doSlide(s);
      else if (s.jumpBuffer > 0) doJump(s);
    }
  }
  s.jumpBuffer = Math.max(0, s.jumpBuffer - dt);
  if (s.sliding > 0 && s.y <= 0) s.sliding = Math.max(0, s.sliding - dt);

  // The world comes towards her.
  for (const o of s.obstacles) o.z -= move;
  for (const p of s.pickups) p.z -= move;
  s.nextRowZ -= move;
  while (s.nextRowZ < SPAWN_AHEAD) spawnRow(s);

  // Bumps.
  for (const o of s.obstacles) {
    if (o.passed || o.hit) continue;
    if (o.z < -0.5) {
      o.passed = true;
      continue;
    }
    if (o.z > 0.6 || s.flying > 0 || s.safe > 0) continue;
    if (Math.abs(s.x - laneX(o.lane)) >= LANE_WIDTH * 0.43) continue;
    const clear = o.kind === "log" ? s.y >= 0.7 : o.kind === "arch" ? s.sliding > 0 && s.y < 0.4 : false;
    if (clear) continue;
    o.hit = true;
    const soft = Boolean(o.hint); // still learning: no heart lost
    if (!soft) s.hearts -= 1;
    s.safe = SAFE_TIME;
    s.slow = 0.8;
    s.events.push({ type: "hit", id: o.id, kind: o.kind, soft });
    if (s.hearts <= 0) {
      s.phase = "over";
      s.events.push({ type: "over" });
      break;
    }
  }

  // Collecting.
  const reach = s.y + 0.9; // about chest height
  for (const p of s.pickups) {
    if (p.taken || p.z > 0.9 || p.z < -0.9) continue;
    if (Math.abs(s.x - laneX(p.lane)) > LANE_WIDTH * 0.52 || Math.abs(reach - p.y) > 1.35) continue;
    p.taken = true;
    if (p.kind === "feather") {
      s.feathers += 1;
      s.events.push({ type: "feather", id: p.id });
    } else if (p.kind === "wind") {
      s.flying = FLY_TIME;
      s.sliding = 0;
      s.slideQueued = false;
      s.events.push({ type: "wind", id: p.id });
      spawnSkyFeathers(s);
    } else if (p.letter === s.word[s.lettersGot]) {
      s.lettersGot += 1;
      s.events.push({ type: "letter", id: p.id, letter: p.letter });
      if (s.lettersGot >= s.word.length) {
        s.events.push({ type: "word", word: s.word });
        s.wordsDone.push(s.word);
        s.feathers += WORD_BONUS;
        s.word = WORDS[s.wordsDone.length % WORDS.length];
        s.lettersGot = 0;
      }
    }
  }

  // Forget what is well behind her.
  if (s.obstacles.length && s.obstacles[0].z < -12) s.obstacles = s.obstacles.filter((o) => o.z >= -12);
  if (s.pickups.length && s.pickups[0].z < -8) s.pickups = s.pickups.filter((p) => p.z >= -8 && !(p.taken && p.z < -1));
}

// ---------------------------------------------------------------------------
// A player that never makes a mistake: used to check that every track can be
// run clean, and for the self-playing preview.

export function autopilot(s: RunnerState): void {
  if (s.phase !== "running" || s.flying > 0) {
    // In the sky: follow the ribbon of feathers.
    if (s.phase === "running") {
      const next = s.pickups.find((p) => !p.taken && p.z > 0.5 && p.z < 8 && p.y > 3);
      if (next && next.lane !== s.lane) press(s, next.lane < s.lane ? "left" : "right");
    }
    return;
  }
  const ahead = s.obstacles.filter((o) => !o.passed && !o.hit && o.z > -0.4);
  if (!ahead.length) return;
  const row = ahead[0].row;
  const cells = ahead.filter((o) => o.row === row);
  const z = cells[0].z;
  const seconds = z / s.speed;
  if (seconds > 0.95) return;
  const kindAt = (lane: number) => cells.find((o) => o.lane === lane)?.kind ?? null;
  const cost = (lane: number) => {
    const k = kindAt(lane);
    const base = k === null ? 0 : k === "log" ? 1 : k === "arch" ? 1.2 : 99;
    return base + Math.abs(lane - s.lane) * 0.3;
  };
  const target = LANES.reduce((best, lane) => (cost(lane) < cost(best) ? lane : best), s.lane as Lane);
  if (target !== s.lane) {
    press(s, target < s.lane ? "left" : "right");
    return;
  }
  const here = kindAt(s.lane);
  if (here === "log" && seconds < 0.3 && onGround(s)) press(s, "jump");
  if (here === "arch" && seconds < 0.26 && s.sliding <= 0 && onGround(s)) press(s, "slide");
}
