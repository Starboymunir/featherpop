"use client";

// Feather Pile — playable prototype of the level-based Feather Match.
// The rules, level generator and hint solver are pure code in
// src/lib/feather-pile.ts; this file is the screen: level trail, the pile,
// the branch, the nests, and the win / try-again cards.

import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Flame, Lock, MapPin, Play, RefreshCw, Shuffle, Sparkles, Star, Undo2 } from "lucide-react";
import { FEATHER_META } from "@/lib/levels";
import type { FeatherType } from "@/lib/missions";
import {
  BRANCH_SIZE,
  PILE_SHUFFLES,
  PILE_UNDOS,
  branchLoad,
  isFree,
  pileHint,
  pileLevelConfig,
  pileReward,
  pileStars,
  pileStep,
  startPile,
  type PileAction,
  type PileState,
  type PileTile,
} from "@/lib/feather-pile";
import { useActiveChild } from "@/lib/use-active-child";
import { completePileLevelAction } from "@/lib/child-progress-actions";
import { pickEagleWordAction } from "@/lib/park-hunt-actions";
import { useNavGuard } from "@/lib/use-nav-guard";
import { Confetti } from "@/components/Confetti";
import {
  childCheer,
  fanfare,
  featherDrop,
  featherPickup,
  jingle,
  pop,
  startMusic,
  stopMusic,
  wordReveal,
  wrongDrop,
} from "@/lib/audio";

// Timings (ms). FLY must cover the hop onto the branch + the "three!" pulse.
const HOP_MS = 300;
const FLY_MS = 430;

/** Best stars per level, one digit each; merge keeps the higher of two saves. */
function mergeStars(a: string, b: string): string {
  const n = Math.max(a.length, b.length);
  let out = "";
  for (let i = 0; i < n; i++) out += String(Math.max(Number(a[i]) || 0, Number(b[i]) || 0));
  return out;
}

// The Falcon (orange) and Joy (yellow) feathers are close in colour at tile
// size, so Falcon is drawn as a clear red-orange here (see .k-falcon in CSS).
const TILE_COLOR: Partial<Record<FeatherType, string>> = { falcon: "#ff5a1f" };
const tileColor = (k: FeatherType) => TILE_COLOR[k] ?? FEATHER_META[k].color;

const TIPS: Record<number, string> = {
  1: "Tap a feather! Three the same fly home to their nest.",
  2: "Feathers underneath are stuck. Take the ones on top first!",
  4: "Careful! The branch only holds 7 feathers.",
  8: "Some feathers are hiding. Uncover them to see their colour!",
};

// ---------------------------------------------------------------------------
// Geometry: everything in the play field is placed from one measured size, so
// the pile, the branch and the nests always fit a phone without scrolling.

interface Layout {
  tile: number;
  u: number;
  ox: number;
  oy: number;
  lift: number;
  slot: number;
  slotGap: number;
  branchX: number;
  branchY: number;
  branchW: number;
  branchH: number;
  nestW: number;
  nestH: number;
  nestX: Partial<Record<FeatherType, number>>;
}

const BRANCH_PAD = 6;

function computeLayout(w: number, h: number, tiles: PileTile[], kinds: FeatherType[], tipSpace: number): Layout {
  const pad = 8;
  const nestH = Math.max(50, Math.min(76, h * 0.13));
  const slotGap = 4;
  const slot = Math.min(58, (w - pad * 2 - BRANCH_PAD * 2 - slotGap * (BRANCH_SIZE - 1)) / BRANCH_SIZE);
  const branchW = slot * BRANCH_SIZE + slotGap * (BRANCH_SIZE - 1) + BRANCH_PAD * 2;
  const branchH = slot + BRANCH_PAD * 2;
  const branchX = (w - branchW) / 2;
  const branchY = h - branchH - 4;

  const top = nestH + 8 + tipSpace;
  const areaW = w - pad * 2;
  const areaH = branchY - 12 - top;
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
  const extW = maxX + 2 - minX;
  const extH = maxY + 2 - minY;
  const liftK = 0.12; // each layer sits a little higher, as a share of u
  const u = Math.max(8, Math.min(40, areaW / extW, areaH / (extH + maxZ * liftK)));
  const lift = u * liftK;
  const ox = pad + (areaW - extW * u) / 2 - minX * u;
  const oy = top + (areaH - (extH * u + maxZ * lift)) / 2 + maxZ * lift - minY * u;

  const nestX: Partial<Record<FeatherType, number>> = {};
  kinds.forEach((k, i) => {
    nestX[k] = pad + ((i + 0.5) * areaW) / kinds.length;
  });
  return {
    tile: u * 2,
    u,
    ox,
    oy,
    lift,
    slot,
    slotGap,
    branchX,
    branchY,
    branchW,
    branchH,
    nestW: Math.min(nestH * 1.2, areaW / kinds.length - 6),
    nestH,
    nestX,
  };
}

function tilePlacement(t: PileTile, branchIndex: number, L: Layout): { x: number; y: number; scale: number; z: number } {
  if (t.phase === "pile") {
    return { x: L.ox + t.x * L.u, y: L.oy + t.y * L.u - t.z * L.lift, scale: 1, z: 10 + t.z };
  }
  if (t.phase === "branch") {
    const cx = L.branchX + BRANCH_PAD + branchIndex * (L.slot + L.slotGap) + L.slot / 2;
    const cy = L.branchY + BRANCH_PAD + L.slot / 2;
    return { x: cx - L.tile / 2, y: cy - L.tile / 2, scale: (L.slot * 0.96) / L.tile, z: 200 + branchIndex };
  }
  // Flying home to (or already in) the nest.
  const cx = L.nestX[t.kind] ?? 0;
  const cy = L.nestH * 0.5;
  return { x: cx - L.tile / 2, y: cy - L.tile / 2, scale: Math.min(0.5, (L.nestW * 0.5) / L.tile), z: 300 };
}

// ---------------------------------------------------------------------------

interface WinResult {
  level: number;
  stars: 1 | 2 | 3;
  awarded: number;
  firstClear: boolean;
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
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  // The latest game state for event handlers and timers (never read in render).
  const gameRef = useRef<PileState | null>(null);
  const timers = useRef<{ ids: number[]; hint: number | null }>({ ids: [], hint: null });
  const runRef = useRef(0);
  const attemptsRef = useRef<Record<number, number>>({});
  const threesRef = useRef(0);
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

  /** Nudge a child who has stopped: pulse a feather that leads to a win. */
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
    armHint(level);
    startMusic();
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
    setView("map");
  }

  function onWin(won: PileState) {
    const helpers = PILE_UNDOS - won.undoLeft + (PILE_SHUFFLES - won.shuffleLeft);
    const earned = pileStars(helpers);
    const firstClear = won.level >= unlocked;
    setResult({ level: won.level, stars: earned, awarded: firstClear ? pileReward(won.level) : 0, firstClear });
    setLocal((l) => ({
      unlocked: Math.max(l.unlocked, won.level + 1),
      stars: mergeStars(l.stars, "0".repeat(won.level - 1) + String(earned)),
    }));
    setConfettiKey((k) => k + 1);
    fanfare();
    later(() => childCheer(), 300);
    later(() => wordReveal(), 900);
    completePileLevelAction(won.level, earned).catch(() => null);
  }

  function onTap(id: number) {
    const cur = gameRef.current;
    if (!cur || cur.status !== "playing") return;
    const tile = cur.tiles.find((t) => t.id === id);
    if (!tile || tile.phase !== "pile") return;
    if (!isFree(tile, cur.tiles)) {
      // Stuck under another feather — wobble to show it can't move yet.
      setShakeId(id);
      later(() => setShakeId((s) => (s === id ? null : s)), 380);
      return;
    }
    const next = pileStep(cur, { type: "pick", id });
    if (next === cur) return;
    commit(next);
    featherPickup();
    setHintId(null);
    armHint(next.level);

    const three = next.tiles.filter((t) => t.matched && !cur.tiles.find((c) => c.id === t.id)?.matched).map((t) => t.id);
    if (three.length) {
      const step = threesRef.current++;
      later(() => {
        apply({ type: "fly", ids: three });
        featherDrop();
        jingle(step % 7);
      }, HOP_MS);
      later(() => {
        const after = apply({ type: "land", ids: three });
        if (after?.status === "won") onWin(after);
      }, HOP_MS + FLY_MS);
    }
    if (next.status === "lost") later(() => wrongDrop(), HOP_MS);
  }

  function onUndo() {
    const cur = gameRef.current;
    const next = apply({ type: "undo" });
    if (!next || next === cur) return;
    pop();
    setHintId(null);
    armHint(next.level);
  }

  function onShuffle() {
    const cur = gameRef.current;
    const next = apply({ type: "shuffle" });
    if (!next || next === cur) return;
    pop();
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
      <div className="sort-stage pile-stage">
        <LevelMap unlocked={unlocked} stars={stars} onPlay={(level) => startLevel(level)} />
      </div>
    );
  }

  // Tutorial levels keep a strip under the nests for the tip, so it never covers a feather.
  const levelTip = TIPS[game.level] ?? null;
  const L = size ? computeLayout(size.w, size.h, game.tiles, game.kinds, levelTip ? 46 : 0) : null;
  const load = branchLoad(game);
  const total = game.tiles.length;
  const gone = game.tiles.filter((t) => t.phase === "gone").length;
  const letters = word ? word.toUpperCase().split("") : [];
  const shown = game.status === "won" ? letters.length : Math.floor((gone / total) * letters.length);
  const tip = game.moves < 3 ? levelTip : null;
  const canUndo = game.undoLeft > 0 && game.lastPicked !== null;

  return (
    <div className={`sort-stage pile-stage ${game.config.hard ? "is-hard" : ""}`}>
      <Confetti trigger={confettiKey} pieces={80} />

      <header className="pile-hud">
        <button type="button" className="pile-back" onClick={backToMap} aria-label="Back to levels">
          <ArrowLeft aria-hidden className="h-5 w-5" />
        </button>
        <div className="pile-level">
          <span>Level {game.level}</span>
          {game.config.hard ? (
            <em className="pile-hard" role="img" aria-label="Hard level" title="Hard level">
              <Flame aria-hidden className="h-4 w-4" />
            </em>
          ) : null}
        </div>
        {letters.length ? (
          <div className="pile-word" aria-label={`Magic word: ${shown} of ${letters.length} letters found`}>
            {letters.map((ch, i) => (
              <span key={i} className={`pile-letter ${i < shown ? "is-on" : ""}`}>
                {i < shown ? ch : "?"}
              </span>
            ))}
          </div>
        ) : (
          <span className="pile-word" aria-hidden />
        )}
      </header>

      <div className="pile-field" ref={fieldRef}>
        {L ? (
          <>
            {game.kinds.map((k) => {
              const have = game.collected[k] ?? 0;
              const need = game.totals[k] ?? 0;
              return (
                <div
                  key={k}
                  className={`pile-nest k-${k} ${have >= need ? "is-full" : ""}`}
                  style={{
                    left: (L.nestX[k] ?? 0) - L.nestW / 2,
                    width: L.nestW,
                    height: L.nestH,
                    ["--k" as string]: tileColor(k),
                    ["--glow" as string]: FEATHER_META[k].glow,
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img key={have} className={have ? "is-pop" : ""} src={`/media/sort/nest-${k}.png`} alt="" draggable={false} />
                  <span className="pile-nest-count">
                    {have >= need ? "✓" : `${have}/${need}`}
                  </span>
                </div>
              );
            })}

            <div
              className={`pile-branch ${load >= BRANCH_SIZE - 1 ? "is-danger" : load >= BRANCH_SIZE - 2 ? "is-warn" : ""}`}
              style={{ left: L.branchX, top: L.branchY, width: L.branchW, height: L.branchH }}
              aria-label={`Branch: ${load} of ${BRANCH_SIZE} spaces used`}
            >
              {Array.from({ length: BRANCH_SIZE }, (_, i) => (
                <span
                  key={i}
                  className="pile-slot"
                  style={{ left: BRANCH_PAD + i * (L.slot + L.slotGap), top: BRANCH_PAD, width: L.slot, height: L.slot }}
                />
              ))}
            </div>

            {game.tiles.map((t) => {
              if (t.phase === "gone") return null;
              const free = t.phase === "pile" && isFree(t, game.tiles);
              const faceDown = t.phase === "pile" && t.mystery && !free;
              const place = tilePlacement(t, game.branch.indexOf(t.id), L);
              const meta = FEATHER_META[t.kind];
              const hinted = hintId === t.id && free;
              const cls = [
                "pile-tile",
                faceDown ? "" : `k-${t.kind}`,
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
                width: L.tile,
                height: L.tile,
                transform: `translate3d(${place.x}px, ${place.y}px, 0) scale(${place.scale})`,
                // The hinted feather is lifted above the pile so its pointing hand is never hidden.
                zIndex: hinted ? 150 : place.z,
                ["--k" as string]: faceDown ? "#7a55f0" : tileColor(t.kind),
                ["--glow" as string]: meta.glow,
                ["--rot" as string]: `${t.rot}deg`,
              };
              return (
                <button
                  key={t.id}
                  type="button"
                  className={cls}
                  style={style}
                  onClick={() => onTap(t.id)}
                  tabIndex={free ? 0 : -1}
                  aria-label={faceDown ? "Hidden feather" : free ? meta.name : `${meta.name}, covered`}
                  aria-disabled={!free}
                >
                  <span className="pile-tile-face">
                    {faceDown ? null : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`/media/sort/feather-${t.kind}.png`} alt="" draggable={false} />
                    )}
                  </span>
                  {hinted ? (
                    <span className="pile-tile-hand" aria-hidden>
                      👆
                    </span>
                  ) : null}
                </button>
              );
            })}

            {tip ? (
              <p className="pile-tip" style={{ top: L.nestH + 6 }}>
                {tip}
              </p>
            ) : null}
          </>
        ) : null}
      </div>

      <footer className="pile-tools">
        <button type="button" className="pile-tool" onClick={onUndo} disabled={!canUndo || game.status === "won"}>
          <Undo2 aria-hidden className="h-5 w-5" />
          Undo
          <span className="pile-tool-count">{game.undoLeft}</span>
        </button>
        <button
          type="button"
          className="pile-tool"
          onClick={onShuffle}
          disabled={game.shuffleLeft <= 0 || game.status !== "playing"}
        >
          <Shuffle aria-hidden className="h-5 w-5" />
          Shuffle
          <span className="pile-tool-count">{game.shuffleLeft}</span>
        </button>
      </footer>

      {game.status === "lost" ? (
        <div className="pile-overlay is-late" role="dialog" aria-label="The branch is full">
          <div className="pile-card">
            <span className="pile-card-emoji" aria-hidden>
              🪵
            </span>
            <h2 className="h-display text-3xl">The branch is full!</h2>
            <p>So close! Every explorer wobbles. Have another go.</p>
            <div className="pile-card-actions">
              {canUndo ? (
                <button type="button" className="btn btn-sky" onClick={onUndo}>
                  <Undo2 aria-hidden className="h-5 w-5" />
                  Take the last feather back
                </button>
              ) : null}
              <button type="button" className="btn btn-gold btn-lg" onClick={retry}>
                <RefreshCw aria-hidden className="h-5 w-5" />
                Try again
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={backToMap}>
                All levels
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {result ? (
        <div className="pile-overlay" role="dialog" aria-label={`Level ${result.level} complete`}>
          <div className="pile-card">
            <span className="kicker">
              <Sparkles aria-hidden className="h-4 w-4" />
              Level {result.level} complete
            </span>
            <div className="pile-stars" aria-label={`${result.stars} of 3 stars`}>
              {[1, 2, 3].map((n) => (
                <Star key={n} aria-hidden className={`pile-star ${n <= result.stars ? "is-on" : ""}`} style={{ animationDelay: `${n * 0.16}s` }} />
              ))}
            </div>
            <h2 className="h-display text-3xl">
              <span className="h-gradient">All home safe!</span>
            </h2>
            {result.awarded > 0 ? (
              <p className="pile-reward">
                +{result.awarded} 🪶 {result.awarded === 1 ? "feather" : "feathers"}
              </p>
            ) : (
              <p className="pile-reward is-quiet">Played again for fun</p>
            )}
            {word ? (
              <div className="pile-magic">
                <span>Magic word</span>
                <strong>{word.toUpperCase()}</strong>
              </div>
            ) : null}
            <div className="pile-card-actions">
              <button type="button" className="btn btn-gold btn-lg btn-pulse" onClick={() => startLevel(result.level + 1)}>
                <Play aria-hidden className="h-5 w-5" />
                Level {result.level + 1}
              </button>
              {word ? (
                <button type="button" className="btn btn-sky" onClick={goParkHunt}>
                  <MapPin aria-hidden className="h-5 w-5" />
                  Find it at the park
                </button>
              ) : null}
              <button type="button" className="btn btn-ghost btn-sm" onClick={backToMap}>
                All levels
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Level trail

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

  return (
    <div className="pile-map">
      <div className="pile-map-head">
        <span className="kicker">
          <Sparkles aria-hidden className="h-4 w-4" />
          Feather Pile
        </span>
        <span className="pile-map-stars" aria-label={`${totalStars} stars`}>
          <Star aria-hidden className="h-4 w-4" /> {totalStars}
        </span>
      </div>
      <h1 className="h-display text-2xl">
        <span className="h-gradient">Send the feathers home!</span>
      </h1>

      <div className="pile-trail">
        <svg className="pile-trail-line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          <polyline
            points={levels.map((lv, i) => `${TRAIL_X[lv % 4]},${trailY(i)}`).join(" ")}
            fill="none"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {levels.map((lv, i) => {
          const done = lv < unlocked;
          const current = lv === unlocked;
          const got = Number(stars[lv - 1]) || 0;
          const hard = pileLevelConfig(lv).hard;
          return (
            <button
              key={lv}
              type="button"
              className={`pile-node ${done ? "is-done" : current ? "is-current" : "is-locked"} ${hard ? "is-hard" : ""}`}
              style={{ left: `${TRAIL_X[lv % 4]}%`, top: `${trailY(i)}%` }}
              onClick={() => onPlay(lv)}
              disabled={!done && !current}
              aria-label={`Level ${lv}${hard ? ", hard" : ""}${done ? `, ${got} stars` : current ? ", play" : ", locked"}`}
            >
              {done || current ? <span className="pile-node-num">{lv}</span> : <Lock aria-hidden className="h-5 w-5" />}
              {hard ? (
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
            </button>
          );
        })}
      </div>

      <button type="button" className="btn btn-gold btn-lg btn-pulse pile-play" onClick={() => onPlay(unlocked)}>
        <Play aria-hidden className="h-5 w-5" />
        Play level {unlocked}
      </button>
      <p className="pile-map-sub">
        {cfg.hard ? "🔥 Hard level · " : ""}Win {reward} 🪶 · Three the same fly home!
      </p>
    </div>
  );
}
