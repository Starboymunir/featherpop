"use client";

// Feather Pile — playable prototype of the level-based Feather Match.
// The rules, level generator and hint solver are pure code in
// src/lib/feather-pile.ts; the feather drawings are in src/lib/feather-art.ts.
// The scenery and small drawn pieces are in ./PileScene.tsx.
// This file is the screen: level trail, the pile, the branch, the nests,
// effects and sounds, and the win / try-again cards.

import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Flame, Lightbulb, Lock, MapPin, Play, RefreshCw, Shuffle, Star, Undo2 } from "lucide-react";
import {
  BRANCH_SIZE,
  PILE_SHUFFLES,
  PILE_UNDOS,
  TILE_H,
  TILE_W,
  branchLoad,
  isFree,
  pileHint,
  pileLevelConfig,
  pileReward,
  PILE_REPLAY_REWARD,
  pileStars,
  pileStep,
  startPile,
  type PileAction,
  type PileState,
  type PileTile,
} from "@/lib/feather-pile";
import { designName, designOf } from "@/lib/feather-designs";
import { featherTint } from "@/lib/feather-art";
import { useActiveChild } from "@/lib/use-active-child";
import { completePileLevelAction } from "@/lib/child-progress-actions";
import { pickEagleWordAction } from "@/lib/park-hunt-actions";
import { useNavGuard } from "@/lib/use-nav-guard";
import { Confetti } from "@/components/Confetti";
import { Feather, FeatherDefs, GHOST, MYSTERY } from "./FeatherArt";
import { Branch, BuntingString, HintArrow, NestBack, NestFront, NestTwig, PileScene, buntingSag, worldOf } from "./PileScene";
import {
  pileBlocked,
  pileDanger,
  pileLetter,
  pileLose,
  pilePick,
  pileShuffle,
  pileStar,
  pileStart,
  pileThree,
  pileUndo,
  pileWin,
  startMusic,
  stopMusic,
  wordReveal,
} from "@/lib/audio";

// Timings (ms). FLY must cover the hop onto the branch + the "three!" pulse.
const HOP_MS = 320;
const FLY_MS = 430;

const PRAISE = ["Nice!", "Lovely!", "Super!", "Wow!", "Brilliant!", "Amazing!"];

/** Best stars per level, one digit each; merge keeps the higher of two saves. */
function mergeStars(a: string, b: string): string {
  const n = Math.max(a.length, b.length);
  let out = "";
  for (let i = 0; i < n; i++) out += String(Math.max(Number(a[i]) || 0, Number(b[i]) || 0));
  return out;
}

/** A tiny buzz on phones that support it (Android). Never throws. */
function vibe(pattern: number | number[]) {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(pattern);
  } catch {}
}

const tintOf = (design: number) => featherTint(designOf(design).color);

/** The plain yellow feather: stands for "feathers you win" on chips and the win card. */
const REWARD_FEATHER = 24;

const TIPS: Record<number, string> = {
  1: "Tap a feather! Three the same fly home.",
  2: "Feathers underneath are stuck. Take the ones on top first!",
  4: "Careful! The branch only holds 7 feathers.",
  6: "Look closely! Same colour, but different markings.",
  8: "Some feathers are hiding. Uncover them to see!",
};

// ---------------------------------------------------------------------------
// Geometry: everything in the play field is placed from one measured size, so
// the nests, the pile and the branch always fit a phone without scrolling.

interface Layout {
  w: number;
  u: number;
  tileW: number;
  tileH: number;
  ox: number;
  oy: number;
  lift: number;
  slotW: number;
  slotH: number;
  slotGap: number;
  slotX0: number;
  slotBottom: number;
  barTop: number;
  goalH: number;
  goalW: number;
  goalX: Record<number, number>;
}

const BRANCH_BAR = 18;
/**
 * The drawing is this much bigger than its grid cell (see .pile-feather in
 * CSS). A feather is slimmer than a 2 × 3 cell, so drawing it larger packs
 * the pile like real plumage: neighbours nearly touch and each row tucks its
 * quills behind the tips of the row below.
 */
const ART = 1.3;

function computeLayout(w: number, h: number, tiles: PileTile[], kinds: number[], tipSpace: number): Layout {
  const pad = 8;
  const goalH = Math.max(46, Math.min(64, h * 0.12));
  const slotGap = 2;
  const slotW = Math.min(56, (w - pad * 2 - slotGap * (BRANCH_SIZE - 1)) / BRANCH_SIZE);
  const slotH = slotW * (TILE_H / TILE_W);
  const barTop = h - BRANCH_BAR - 6;
  // Bottom of the grid cell of a perched feather: its drawn quill ends ~9px inside the branch.
  const slotBottom = barTop + 9 - (slotH * (ART - 1)) / 2;
  const slotX0 = (w - (slotW * BRANCH_SIZE + slotGap * (BRANCH_SIZE - 1))) / 2;

  // The nests sit on a twig just under the goal row; the pile starts below it.
  const top = goalH + 9 + tipSpace;
  const areaW = w - pad * 2;
  const areaH = slotBottom - slotH - (slotH * (ART - 1)) / 2 - 8 - top;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let maxZ = 0;
  for (const t of tiles) {
    minX = Math.min(minX, t.x);
    maxX = Math.max(maxX, t.x);
    minY = Math.min(minY, t.y);
    maxY = Math.max(maxY, t.y);
    maxZ = Math.max(maxZ, t.z);
  }
  const extW = maxX + TILE_W - minX;
  const extH = maxY + TILE_H - minY;
  const liftK = 0.16; // each layer sits a little higher, as a share of u
  // The drawing overflows the top and bottom rows by (ART - 1) / 2 of a feather each.
  const u = Math.max(7, Math.min(34, areaW / extW, areaH / (extH + maxZ * liftK + TILE_H * (ART - 1))));
  const lift = u * liftK;
  const ox = pad + (areaW - extW * u) / 2 - minX * u;
  const oy = top + (areaH - (extH * u + maxZ * lift)) / 2 + maxZ * lift - minY * u;

  const goalW = Math.min(60, areaW / kinds.length - 4);
  const goalX: Record<number, number> = {};
  kinds.forEach((k, i) => {
    goalX[k] = w / 2 + (i - (kinds.length - 1) / 2) * (goalW + 4);
  });
  return { w, u, tileW: u * TILE_W, tileH: u * TILE_H, ox, oy, lift, slotW, slotH, slotGap, slotX0, slotBottom, barTop, goalH, goalW, goalX };
}

/** Centre of the i-th space on the branch (where a perched feather's middle sits). */
function slotCentre(i: number, L: Layout): { x: number; y: number } {
  return { x: L.slotX0 + i * (L.slotW + L.slotGap) + L.slotW / 2, y: L.slotBottom - L.slotH / 2 };
}

function tilePlacement(t: PileTile, branchIndex: number, L: Layout): { x: number; y: number; scale: number; z: number } {
  if (t.phase === "pile") {
    // Within a layer, lower rows sit in front, so quills tuck behind the feathers below.
    return { x: L.ox + t.x * L.u, y: L.oy + t.y * L.u - t.z * L.lift, scale: 1, z: 10 + t.z * 10 + Math.round(t.y / (TILE_H / 2)) };
  }
  if (t.phase === "branch") {
    const c = slotCentre(branchIndex, L);
    return { x: c.x - L.tileW / 2, y: c.y - L.tileH / 2, scale: L.slotW / L.tileW, z: 200 + branchIndex };
  }
  // Flying home to its goal.
  const cx = L.goalX[t.kind] ?? L.w / 2;
  return { x: cx - L.tileW / 2, y: L.goalH * 0.42 - L.tileH / 2, scale: (L.goalH * 0.6) / L.tileH, z: 300 };
}

// ---------------------------------------------------------------------------

interface WinResult {
  level: number;
  stars: 1 | 2 | 3;
  awarded: number;
  firstClear: boolean;
}

/** A short-lived effect, anchored to a branch space or a goal so it follows the layout. */
interface Fx {
  id: number;
  kind: "burst" | "praise";
  slot?: number;
  goal?: number;
  tint: string;
  text?: string;
}

export function FeatherPileGame() {
  const router = useRouter();
  const { progress } = useActiveChild();

  // Saved progress comes from the server; `local` covers the moment between
  // a win and the refreshed server data (and families with no active child).
  const [local, setLocal] = useState<{ unlocked: number; stars: string }>({ unlocked: 1, stars: "" });
  const unlocked = Math.max(1, progress.pileLevel ?? 1, local.unlocked);
  const stars = mergeStars(progress.pileStars ?? "", local.stars);

  const [view, setView] = useState<"map" | "play">("map");
  const [game, setGame] = useState<PileState | null>(null);
  const [word, setWord] = useState<string | null>(null);
  const [result, setResult] = useState<WinResult | null>(null);
  const [hintId, setHintId] = useState<number | null>(null);
  const [shakeId, setShakeId] = useState<number | null>(null);
  const [shuffling, setShuffling] = useState(false);
  const [confettiKey, setConfettiKey] = useState(0);
  const [fx, setFx] = useState<Fx[]>([]);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  // The latest game state for event handlers and timers (never read in render).
  const gameRef = useRef<PileState | null>(null);
  const timers = useRef<{ ids: number[]; hint: number | null }>({ ids: [], hint: null });
  const runRef = useRef(0);
  const attemptsRef = useRef<Record<number, number>>({});
  const threesRef = useRef(0);
  const fxId = useRef(0);
  const fieldRef = useRef<HTMLDivElement>(null);

  useNavGuard(view === "play" && game?.status === "playing" && game.moves > 0);

  useEffect(() => {
    const t = timers.current;
    return () => {
      t.ids.forEach((id) => window.clearTimeout(id));
      if (t.hint) window.clearTimeout(t.hint);
      stopMusic();
    };
  }, []);

  useEffect(() => {
    const el = fieldRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      setSize({ w: entry.contentRect.width, h: entry.contentRect.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [view]);

  function later(fn: () => void, ms: number) {
    timers.current.ids.push(window.setTimeout(fn, ms));
  }

  function commit(next: PileState) {
    gameRef.current = next;
    setGame(next);
  }

  function apply(action: PileAction): PileState | null {
    const cur = gameRef.current;
    if (!cur) return null;
    const next = pileStep(cur, action);
    if (next !== cur) commit(next);
    return next;
  }

  function addFx(effect: Omit<Fx, "id">, life = 900) {
    const id = ++fxId.current;
    setFx((list) => [...list, { ...effect, id }]);
    later(() => setFx((list) => list.filter((f) => f.id !== id)), life);
  }

  /** Nudge a child who has stopped: point at a feather that leads to a win. */
  function armHint(level: number) {
    const t = timers.current;
    if (t.hint) window.clearTimeout(t.hint);
    t.hint = window.setTimeout(
      () => {
        const cur = gameRef.current;
        if (cur?.status === "playing") setHintId(pileHint(cur));
      },
      level <= 3 ? 3500 : 7000,
    );
  }

  function startLevel(level: number, attempt = 0) {
    const t = timers.current;
    t.ids.forEach((id) => window.clearTimeout(id));
    t.ids = [];
    const run = ++runRef.current;
    attemptsRef.current[level] = attempt;
    threesRef.current = 0;
    commit(startPile(level, attempt));
    setView("play");
    setResult(null);
    setWord(null);
    setHintId(null);
    setShakeId(null);
    setShuffling(false);
    setFx([]);
    armHint(level);
    startMusic();
    pileStart();
    // The magic word hidden behind this pile (one of this week's Park Hunt words).
    pickEagleWordAction()
      .then((res) => {
        if (runRef.current === run) setWord(res?.word ?? null);
      })
      .catch(() => {});
  }

  function backToMap() {
    const t = timers.current;
    t.ids.forEach((id) => window.clearTimeout(id));
    t.ids = [];
    if (t.hint) window.clearTimeout(t.hint);
    runRef.current++;
    gameRef.current = null;
    setGame(null);
    setResult(null);
    setFx([]);
    setView("map");
  }

  function onWin(won: PileState) {
    const helpers = PILE_UNDOS - won.undoLeft + (PILE_SHUFFLES - won.shuffleLeft);
    const earned = pileStars(helpers);
    const firstClear = won.level >= unlocked;
    setResult({ level: won.level, stars: earned, awarded: firstClear ? pileReward(won.level) : PILE_REPLAY_REWARD, firstClear });
    setLocal((l) => ({
      unlocked: Math.max(l.unlocked, won.level + 1),
      stars: mergeStars(l.stars, "0".repeat(won.level - 1) + String(earned)),
    }));
    setConfettiKey((k) => k + 1);
    pileWin();
    vibe([20, 60, 20, 60, 40]);
    // One ding per star, in time with the stars popping onto the card.
    for (let i = 0; i < earned; i++) later(() => pileStar(i), 760 + i * 180);
    later(() => wordReveal(), 1800);
    completePileLevelAction(won.level, earned).catch(() => null);
  }

  function onTap(id: number) {
    const cur = gameRef.current;
    if (!cur || cur.status !== "playing") return;
    const tile = cur.tiles.find((t) => t.id === id);
    if (!tile || tile.phase !== "pile") return;
    if (!isFree(tile, cur.tiles)) {
      // Stuck under another feather — wobble to show it can't move yet.
      pileBlocked();
      vibe(6);
      setShakeId(id);
      later(() => setShakeId((s) => (s === id ? null : s)), 380);
      return;
    }
    const next = pileStep(cur, { type: "pick", id });
    if (next === cur) return;
    commit(next);
    setHintId(null);
    armHint(next.level);

    const three = next.tiles.filter((t) => t.matched && !cur.tiles.find((c) => c.id === t.id)?.matched).map((t) => t.id);
    const load = branchLoad(next);
    pilePick(Math.min(BRANCH_SIZE, load + three.length));
    vibe(8);

    if (three.length) {
      const step = threesRef.current++;
      const tint = tintOf(tile.kind);
      const middle = next.branch.indexOf(three[1]);
      const last = next.tiles.filter((t) => t.phase === "pile").length === 0 && load === 0;
      later(() => {
        apply({ type: "fly", ids: three });
        pileThree(step);
        vibe([10, 40, 22]);
        addFx({ kind: "burst", slot: middle, tint });
        if (!last) addFx({ kind: "praise", slot: middle, tint, text: PRAISE[step % PRAISE.length] });
      }, HOP_MS);
      later(() => {
        const before = gameRef.current;
        const after = apply({ type: "land", ids: three });
        if (!after) return;
        addFx({ kind: "burst", goal: tile.kind, tint }, 700);
        // A new letter of the magic word?
        if (word && before && lettersShown(after, word.length) > lettersShown(before, word.length)) pileLetter();
        if (after.status === "won") onWin(after);
      }, HOP_MS + FLY_MS);
    } else if (next.status === "lost") {
      later(() => {
        pileLose();
        vibe(90);
      }, HOP_MS);
    } else if (load === BRANCH_SIZE - 1) {
      later(() => pileDanger(), HOP_MS);
    }
  }

  function onUndo() {
    const cur = gameRef.current;
    const next = apply({ type: "undo" });
    if (!next || next === cur) return;
    pileUndo();
    setHintId(null);
    armHint(next.level);
  }

  function onShuffle() {
    const cur = gameRef.current;
    const next = apply({ type: "shuffle" });
    if (!next || next === cur) return;
    pileShuffle();
    setHintId(null);
    setShuffling(true);
    later(() => setShuffling(false), 450);
    armHint(next.level);
  }

  function retry() {
    const cur = gameRef.current;
    if (!cur) return;
    startLevel(cur.level, (attemptsRef.current[cur.level] ?? 0) + 1);
  }

  function goParkHunt() {
    if (!word) return;
    router.push(`/park-hunt?word=${encodeURIComponent(word)}`);
  }

  // -------------------------------------------------------------------------

  if (view === "map" || !game) {
    return (
      <div className="pile-stage is-map" data-world={worldOf(unlocked).key}>
        <PileScene />
        <FeatherDefs designs={[...MAP_FEATHERS, REWARD_FEATHER]} />
        <LevelMap unlocked={unlocked} stars={stars} onPlay={(level) => startLevel(level)} />
      </div>
    );
  }

  const world = worldOf(game.level);
  const hard = game.config.hard;
  // Tutorial levels keep a strip under the nests for the tip, so it never covers a feather.
  const levelTip = TIPS[game.level] ?? null;
  const L = size ? computeLayout(size.w, size.h, game.tiles, game.kinds, levelTip ? 46 : 0) : null;
  const load = branchLoad(game);
  const letters = word ? word.toUpperCase().split("") : [];
  const shown = letters.length ? lettersShown(game, letters.length) : 0;
  const tip = game.moves < 3 ? levelTip : null;
  const canUndo = game.undoLeft > 0 && game.lastPicked !== null;
  const alarm = game.status === "won" ? "" : load >= BRANCH_SIZE - 1 ? "is-danger" : load >= BRANCH_SIZE - 2 ? "is-warn" : "";

  return (
    <div className={`pile-stage ${hard ? "is-hard" : ""}`} data-world={world.key}>
      <PileScene />
      <FeatherDefs designs={[...game.kinds, REWARD_FEATHER]} />
      <Confetti trigger={confettiKey} pieces={90} />

      <header className="pile-hud">
        <button type="button" className="pile-back" onClick={backToMap} aria-label="Back to levels">
          <ArrowLeft aria-hidden className="h-5 w-5" strokeWidth={3} />
        </button>
        <div className={`pile-sign ${hard ? "is-hard" : ""}`} title={hard ? "Hard level" : undefined}>
          {hard ? <Flame aria-hidden className="h-4 w-4" /> : null}
          <small>Level</small>
          <b>{game.level}</b>
        </div>
        {letters.length ? (
          <div
            className="pile-word"
            style={{ ["--n" as string]: letters.length }}
            aria-label={`Magic word: ${shown} of ${letters.length} letters found`}
          >
            <BuntingString />
            {letters.map((ch, i) => (
              <span
                key={i}
                className={`pile-flag ${i < shown ? "is-on" : ""}`}
                style={{
                  ["--sag" as string]: `${buntingSag(i, letters.length).toFixed(1)}px`,
                  ["--tilt" as string]: `${i % 2 ? 3 : -3}deg`,
                }}
              >
                <b>{i < shown ? ch : "?"}</b>
              </span>
            ))}
          </div>
        ) : (
          <span className="pile-word" aria-hidden />
        )}
      </header>

      <div className={`pile-field ${alarm}`} ref={fieldRef}>
        <div className="pile-dust" aria-hidden>
          {Array.from({ length: 8 }, (_, i) => (
            <i key={i} />
          ))}
        </div>

        {L ? (
          <>
            <NestTwig top={L.goalH - 9} width={L.w} />
            {game.kinds.map((k, i) => {
              const left = (game.totals[k] ?? 0) - (game.collected[k] ?? 0);
              return (
                <div
                  key={k}
                  className={`pile-goal ${left <= 0 ? "is-done" : ""}`}
                  style={{
                    left: (L.goalX[k] ?? 0) - L.goalW / 2,
                    width: L.goalW,
                    height: L.goalH,
                    ["--lean" as string]: `${i % 2 ? 7 : -7}deg`,
                  }}
                  aria-label={`${designName(k)}: ${left <= 0 ? "all home" : `${left} to go`}`}
                >
                  <NestBack />
                  <span key={left} className={left < (game.totals[k] ?? 0) ? "pile-goal-art is-pop" : "pile-goal-art"}>
                    <Feather design={k} />
                  </span>
                  <NestFront />
                  <b>{left <= 0 ? "✓" : left}</b>
                </div>
              );
            })}

            <Branch top={L.barTop} width={L.w} />
            {Array.from({ length: BRANCH_SIZE }, (_, i) => {
              const c = slotCentre(i, L);
              return (
                <span
                  key={i}
                  className="pile-ghost"
                  style={{ left: c.x - L.slotW / 2, top: c.y - L.slotH / 2, width: L.slotW, height: L.slotH }}
                >
                  <Feather design={GHOST} />
                </span>
              );
            })}

            {game.tiles.map((t) => {
              if (t.phase === "gone") return null;
              const free = t.phase === "pile" && isFree(t, game.tiles);
              const faceDown = t.phase === "pile" && t.mystery && !free;
              const place = tilePlacement(t, game.branch.indexOf(t.id), L);
              const hinted = hintId === t.id && free;
              const cls = [
                "pile-tile",
                `ph-${t.phase}`,
                t.phase === "pile" ? (free ? "is-free" : "is-covered") : "",
                faceDown ? "is-facedown" : "",
                t.phase === "pile" && t.mystery && free ? "is-revealed" : "",
                t.matched && t.phase === "branch" ? "is-matched" : "",
                hinted ? "is-hint" : "",
                shakeId === t.id ? "is-shake" : "",
                shuffling && t.phase === "pile" ? "is-shuffling" : "",
              ]
                .filter(Boolean)
                .join(" ");
              const style: CSSProperties = {
                width: L.tileW,
                height: L.tileH,
                transform: `translate3d(${place.x}px, ${place.y}px, 0) scale(${place.scale})`,
                // The hinted feather is lifted above the pile so its arrow is never hidden.
                zIndex: hinted ? 150 : place.z,
                ["--glow" as string]: tintOf(t.kind),
                ["--rot" as string]: `${t.rot}deg`,
                ["--d" as string]: `${-((t.id * 0.47) % 3.4).toFixed(2)}s`,
              };
              return (
                <button
                  key={t.id}
                  type="button"
                  className={cls}
                  style={style}
                  onClick={() => onTap(t.id)}
                  tabIndex={free ? 0 : -1}
                  aria-label={faceDown ? "Hidden feather" : free ? designName(t.kind) : `${designName(t.kind)}, covered`}
                  aria-disabled={!free}
                >
                  <Feather design={faceDown ? MYSTERY : t.kind} className="pile-feather" />
                  {hinted ? <HintArrow /> : null}
                </button>
              );
            })}

            {fx.map((f) => {
              const at =
                f.slot !== undefined
                  ? slotCentre(f.slot, L)
                  : { x: f.goal !== undefined ? (L.goalX[f.goal] ?? L.w / 2) : L.w / 2, y: L.goalH / 2 };
              return f.kind === "praise" ? (
                // Kept away from the edges so a long word is never cut off.
                <span
                  key={f.id}
                  className="pile-praise"
                  style={{ left: Math.min(Math.max(at.x, 92), L.w - 92), top: at.y, ["--tint" as string]: f.tint }}
                >
                  {f.text}
                </span>
              ) : (
                <span key={f.id} className="pile-burst" style={{ left: at.x, top: at.y, ["--tint" as string]: f.tint }} aria-hidden>
                  {Array.from({ length: 10 }, (_, i) => (
                    <i key={i} style={{ ["--a" as string]: `${i * 36}deg`, ["--r" as string]: `${38 + (i % 3) * 16}px` }} />
                  ))}
                </span>
              );
            })}

            {tip ? (
              <p className="pile-tip" style={{ top: L.goalH + 12 }}>
                <Lightbulb aria-hidden />
                {tip}
              </p>
            ) : null}
          </>
        ) : null}
      </div>

      <footer className="pile-tools">
        <button type="button" className="pile-tool is-undo" onClick={onUndo} disabled={!canUndo || game.status === "won"}>
          <Undo2 aria-hidden className="h-5 w-5" strokeWidth={3} />
          Undo
          <span className="pile-tool-count">{game.undoLeft}</span>
        </button>
        <button
          type="button"
          className="pile-tool is-shuffle"
          onClick={onShuffle}
          disabled={game.shuffleLeft <= 0 || game.status !== "playing"}
        >
          <Shuffle aria-hidden className="h-5 w-5" strokeWidth={3} />
          Shuffle
          <span className="pile-tool-count">{game.shuffleLeft}</span>
        </button>
      </footer>

      {/* A banner swoops across as each level (or retry) starts. Purely decorative; taps pass through. */}
      <div key={`${game.level}-${game.attempt}`} className={`pile-intro ${hard ? "is-hard" : ""}`} aria-hidden>
        <small>{hard ? "Hard level!" : `World ${world.number} · ${world.name}`}</small>
        <strong>Level {game.level}</strong>
      </div>

      {game.status === "lost" ? (
        <div className="pile-overlay is-late" role="dialog" aria-label="The branch is full">
          <div className="pile-card is-lost">
            <div className="pile-ribbon is-sky">
              <i />
              <i />
              <span>So close!</span>
            </div>
            {/* The seven feathers that filled the branch, wobbling on it. */}
            <div className="pile-fullbranch" aria-hidden>
              {game.branch.slice(0, BRANCH_SIZE).map((id) => {
                const kind = game.tiles.find((t) => t.id === id)?.kind;
                return kind === undefined ? null : <Feather key={id} design={kind} />;
              })}
              <i />
            </div>
            <h2 className="pile-card-title is-ink">The branch is full!</h2>
            <p>Every explorer wobbles. Have another go!</p>
            <div className="pile-card-actions">
              {canUndo ? (
                <button type="button" className="pile-btn is-sky" onClick={onUndo}>
                  <Undo2 aria-hidden className="h-5 w-5" strokeWidth={3} />
                  Take the last one back
                </button>
              ) : null}
              <button type="button" className="pile-btn is-gold is-big" onClick={retry}>
                <RefreshCw aria-hidden className="h-5 w-5" strokeWidth={3} />
                Try again
              </button>
              <button type="button" className="pile-link" onClick={backToMap}>
                All levels
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {result ? (
        <div className="pile-overlay is-win" role="dialog" aria-label={`Level ${result.level} complete`}>
          <div className="pile-card is-win">
            <div className="pile-card-fan" aria-hidden>
              {game.kinds.slice(0, 3).map((k) => (
                <Feather key={k} design={k} />
              ))}
            </div>
            <div className="pile-ribbon">
              <i />
              <i />
              <span>Level {result.level} complete!</span>
            </div>
            <div className="pile-stars" aria-label={`${result.stars} of 3 stars`}>
              {[1, 2, 3].map((n) => (
                <Star key={n} aria-hidden className={`pile-star ${n <= result.stars ? "is-on" : ""}`} style={{ animationDelay: `${0.45 + n * 0.18}s` }} />
              ))}
            </div>
            <h2 className="pile-card-title">All home safe!</h2>
            {result.awarded > 0 ? (
              <p className="pile-reward">
                +{result.awarded}
                <Feather design={REWARD_FEATHER} />
                {result.awarded === 1 ? "feather" : "feathers"}
              </p>
            ) : (
              <p className="pile-reward is-quiet">Played again for fun</p>
            )}
            {word ? (
              <div className="pile-magic">
                <span>Magic word</span>
                <strong className="pile-magic-word" style={{ ["--n" as string]: word.length }} aria-label={word.toUpperCase()}>
                  {word
                    .toUpperCase()
                    .split("")
                    .map((ch, i) => (
                      <i key={i} aria-hidden style={{ animationDelay: `${1.7 + i * 0.07}s` }}>
                        {ch}
                      </i>
                    ))}
                </strong>
              </div>
            ) : null}
            <div className="pile-card-actions">
              <button type="button" className="pile-btn is-gold is-big is-bob" onClick={() => startLevel(result.level + 1)}>
                <Play aria-hidden className="h-5 w-5" fill="currentColor" />
                Level {result.level + 1}
              </button>
              {word ? (
                <button type="button" className="pile-btn is-sky" onClick={goParkHunt}>
                  <MapPin aria-hidden className="h-5 w-5" strokeWidth={3} />
                  Find it at the park
                </button>
              ) : null}
              <button type="button" className="pile-link" onClick={backToMap}>
                All levels
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** How many letters of an n-letter magic word the cleared part of the pile has uncovered. */
function lettersShown(g: PileState, n: number): number {
  if (g.status === "won") return n;
  const gone = g.tiles.filter((t) => t.phase === "gone").length;
  return Math.floor((gone / g.tiles.length) * n);
}

// ---------------------------------------------------------------------------
// Level trail

/** Three feathers shown as a crest behind the logo (pink eye, yellow dots, blue stripes). */
const MAP_FEATHERS = [3, 26, 7];

const TRAIL_X = [50, 76, 50, 24]; // % across, by level number — a gentle zigzag
const TRAIL_SHOWN = 5;
/** Vertical position (% down the trail) of the i-th shown level; level 0 is at the bottom. */
const trailY = (i: number) => ((TRAIL_SHOWN - 0.5 - i) / TRAIL_SHOWN) * 100;

function LevelMap({ unlocked, stars, onPlay }: { unlocked: number; stars: string; onPlay: (level: number) => void }) {
  const first = Math.max(1, unlocked - 1);
  const levels = Array.from({ length: TRAIL_SHOWN }, (_, i) => first + i);
  const totalStars = stars.split("").reduce((s, d) => s + (Number(d) || 0), 0);
  const cfg = pileLevelConfig(unlocked);
  const reward = pileReward(unlocked);
  const world = worldOf(unlocked);
  const point = (lv: number, i: number) => `${TRAIL_X[lv % 4]},${trailY(i)}`;

  return (
    <div className="pile-map">
      <div className="pile-map-top">
        <span className="pile-chip">
          <b>World {world.number}</b>
          {world.name}
        </span>
        <span className="pile-chip is-gold" aria-label={`${totalStars} stars`}>
          <Star aria-hidden className="h-4 w-4" strokeWidth={2.4} /> {totalStars}
        </span>
      </div>
      <div className="pile-logo">
        <div className="pile-crest" aria-hidden>
          {MAP_FEATHERS.map((d) => (
            <Feather key={d} design={d} />
          ))}
        </div>
        <h1>
          <span>Feather</span> <strong>Pile</strong>
        </h1>
      </div>

      <div className="pile-trail">
        <svg className="pile-trail-line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          <polyline points={levels.map(point).join(" ")} fill="none" vectorEffect="non-scaling-stroke" />
          {/* The stretch already walked, from the last cleared level to the one to play. */}
          {first < unlocked ? (
            <polyline className="is-walked" points={levels.slice(0, 2).map(point).join(" ")} fill="none" vectorEffect="non-scaling-stroke" />
          ) : null}
        </svg>
        {levels.map((lv, i) => {
          const done = lv < unlocked;
          const current = lv === unlocked;
          const got = Number(stars[lv - 1]) || 0;
          const levelHard = pileLevelConfig(lv).hard;
          return (
            <button
              key={lv}
              type="button"
              className={`pile-node ${done ? "is-done" : current ? "is-current" : "is-locked"} ${levelHard ? "is-hard" : ""}`}
              style={{ left: `${TRAIL_X[lv % 4]}%`, top: `${trailY(i)}%` }}
              onClick={() => onPlay(lv)}
              disabled={!done && !current}
              aria-label={`Level ${lv}${levelHard ? ", hard" : ""}${done ? `, ${got} stars` : current ? ", play" : ", locked"}`}
            >
              {done || current ? <span className="pile-node-num">{lv}</span> : <Lock aria-hidden className="h-5 w-5" strokeWidth={2.6} />}
              {levelHard ? (
                <span className="pile-node-flame" aria-hidden>
                  <Flame className="h-3.5 w-3.5" />
                </span>
              ) : null}
              {done ? (
                <span className="pile-node-stars" aria-hidden>
                  {[1, 2, 3].map((n) => (
                    <Star key={n} className={n <= got ? "is-on" : ""} />
                  ))}
                </span>
              ) : null}
              {current ? (
                <span className="pile-node-marker" aria-hidden>
                  <Feather design={MAP_FEATHERS[0]} />
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <button type="button" className="pile-btn is-gold is-big is-bob pile-play" onClick={() => onPlay(unlocked)}>
        <Play aria-hidden className="h-5 w-5" fill="currentColor" />
        Play level {unlocked}
      </button>
      <p className="pile-map-sub">
        {cfg.hard ? (
          <span className="pile-chip is-hot">
            <Flame aria-hidden className="h-3.5 w-3.5" /> Hard level
          </span>
        ) : null}
        <span className="pile-chip">
          <Feather design={REWARD_FEATHER} className="pile-chip-feather" /> Win +{reward}
        </span>
        <span className="pile-chip">Three the same fly home!</span>
      </p>
    </div>
  );
}
