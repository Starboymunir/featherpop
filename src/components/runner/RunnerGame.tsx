"use client";

// Feather Run — the screen around the 3D runner: score, hearts, the word
// being spelled, swipe and keyboard controls, and the start / pause / end
// cards. The 3D part (src/lib/runner) is loaded only when this page opens.
//
// PROTOTYPE: nothing is saved to the child's account yet. The best distance
// is remembered on the device only.

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Home, Pause, Play, RotateCcw } from "lucide-react";
import { FpIcon } from "@/components/FpIcon";
import { awardFeatherPopAction } from "@/lib/child-progress-actions";
import { runReward } from "@/lib/feather-rewards";
import { STATION_THEMES } from "@/lib/park-hunt";

// The trail passes the places of her story, in the order the Park Hunt
// stations tell it: the first after FIRST_PLACE metres, then one every
// PLACE_GAP. Reaching one is called out on the screen.
const FIRST_PLACE = 120;
const PLACE_GAP = 260;
const PLACES = STATION_THEMES.map((station, i) => ({ at: FIRST_PLACE + i * PLACE_GAP, name: station.label }));
import type { Hud, RunnerEngine } from "@/lib/runner/engine";
import type { Move, RunnerEvent, RunnerState } from "@/lib/runner/sim";
import {
  birdWhoosh,
  eagleVoice,
  featherPickup,
  isMusicEnabled,
  pileLetter,
  pileLose,
  pop,
  setMusicEnabled,
  spiderVoice,
  startMusic,
  unlockVoiceClips,
  wordReveal,
  wrongDrop,
} from "@/lib/audio";

type Screen = "loading" | "ready" | "running" | "paused" | "over" | "failed";

const BEST_KEY = "fp_run_best";
const PLAYED_KEY = "fp_run_played";
const SWIPE = 22; // pixels a finger must travel to count as a swipe

const HINTS = {
  dodge: { arrow: "↔", text: "Swipe left or right!" },
  jump: { arrow: "↑", text: "Swipe up to jump!" },
  slide: { arrow: "↓", text: "Swipe down to slide!" },
} as const;

function readNumber(key: string): number {
  try {
    return Number(localStorage.getItem(key)) || 0;
  } catch {
    return 0;
  }
}
function remember(key: string, value: number): void {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    /* storage blocked: the run still works */
  }
}

export function RunnerGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<RunnerEngine | null>(null);
  const [screen, setScreen] = useState<Screen>("loading");
  const [hud, setHud] = useState<Hud | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const [result, setResult] = useState<{ distance: number; caught: number; reward: number; words: string[]; best: number; isBest: boolean } | null>(null);
  const [debug, setDebug] = useState<string | null>(null);
  const lastFeatherSound = useRef(0);
  const nextPlace = useRef(0);

  // The engine's report, a few times a second: keep it, and call out a place of her story when she reaches it.
  const onHud = useCallback((h: Hud) => {
    setHud(h);
    const place = PLACES[nextPlace.current];
    if (h.phase === "running" && place && h.distance >= place.at) {
      nextPlace.current += 1;
      setToast({ id: Date.now(), text: `You reached ${place.name}!` });
    }
  }, []);

  // What just happened in the run → a sound, a message, or the end card.
  const onEvent = useCallback((e: RunnerEvent, s: RunnerState) => {
    if (e.type === "feather") {
      const now = performance.now();
      if (now - lastFeatherSound.current > 90) {
        lastFeatherSound.current = now;
        featherPickup();
      }
    } else if (e.type === "letter") pileLetter();
    else if (e.type === "word") {
      wordReveal();
      setToast({ id: Date.now(), text: `You spelled ${e.word}!` });
    } else if (e.type === "wind") {
      birdWhoosh();
      eagleVoice();
      setToast({ id: Date.now(), text: "Fly, Ms. Feather Pop!" });
    } else if (e.type === "hit") {
      wrongDrop();
      if (e.soft) setToast({ id: Date.now(), text: "Oops! Try that one again." });
    } else if (e.type === "over") {
      pileLose();
      const distance = Math.floor(s.distance);
      const before = readNumber(BEST_KEY);
      const isBest = distance > before;
      if (isBest) remember(BEST_KEY, distance);
      remember(PLAYED_KEY, 1);
      // The feathers caught on the road turn into feathers to keep at the same
      // rate every game pays (lib/feather-rewards), and go to the explorer.
      const reward = runReward(s.feathers);
      if (reward > 0) void awardFeatherPopAction(reward).catch(() => {});
      setResult({ distance, caught: s.feathers, reward, words: s.wordsDone.slice(), best: Math.max(before, distance), isBest });
      setScreen("over");
    }
  }, []);

  // Start the 3D engine once the canvas is on the page.
  useEffect(() => {
    let cancelled = false;
    let engine: RunnerEngine | null = null;
    const q = new URLSearchParams(window.location.search);
    (async () => {
      try {
        const { RunnerEngine: Engine } = await import("@/lib/runner/engine");
        if (cancelled || !canvasRef.current) return;
        engine = new Engine(canvasRef.current, {
          teach: readNumber(PLAYED_KEY) === 0,
          theme: q.get("theme") === "day" ? "day" : q.get("theme") === "night" ? "night" : "jungle",
          onHud,
          onEvent,
        });
        engineRef.current = engine;
        if (q.get("auto") === "1") engine.setAuto(true);
        // In frame-counter mode the engine can be inspected from the console.
        if (q.get("fps") === "1") (window as unknown as { featherRun?: RunnerEngine }).featherRun = engine;
        setScreen("ready");
      } catch (err) {
        console.warn("[run] could not start the 3D view", err);
        if (!cancelled) setScreen("failed");
      }
    })();
    const onResize = () => engineRef.current?.resize();
    window.addEventListener("resize", onResize);
    // A frame counter for checking phones: /run?fps=1
    const timer = q.get("fps") === "1" ? window.setInterval(() => {
      const st = engineRef.current?.stats();
      if (st) setDebug(`${st.fps} fps · ${st.calls} draws · ${Math.round(st.triangles / 1000)}k tris · x${st.ratio}`);
    }, 500) : 0;
    return () => {
      cancelled = true;
      window.removeEventListener("resize", onResize);
      if (timer) window.clearInterval(timer);
      engine?.dispose();
      engineRef.current = null;
    };
  }, [onEvent, onHud]);

  // Leaving the tab pauses the run.
  useEffect(() => {
    const onHide = () => {
      if (document.hidden && engineRef.current?.phase === "running") {
        engineRef.current.setPaused(true);
        setScreen("paused");
      }
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, []);

  const start = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    // This tap is what lets the browser play sound.
    pop();
    if (!isMusicEnabled()) setMusicEnabled(true);
    unlockVoiceClips();
    startMusic();
    if (engine.phase !== "ready") engine.reset({ teach: false });
    nextPlace.current = 0;
    engine.setPaused(false);
    engine.start();
    setResult(null);
    setScreen("running");
    window.setTimeout(() => spiderVoice(), 500);
  }, []);

  const pause = useCallback(() => {
    engineRef.current?.setPaused(true);
    setScreen("paused");
  }, []);
  const resume = useCallback(() => {
    engineRef.current?.setPaused(false);
    setScreen("running");
  }, []);

  const move = useCallback((m: Move) => engineRef.current?.press(m), []);

  // Keyboard (for laptops and for testing).
  useEffect(() => {
    const keys: Record<string, Move> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "jump", ArrowDown: "slide", a: "left", d: "right", w: "jump", s: "slide", " ": "jump" };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" && (screen === "ready" || screen === "over")) return start();
      if (e.key === "Escape" && screen === "running") return pause();
      const m = keys[e.key];
      if (m && screen === "running") {
        e.preventDefault();
        move(m);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [screen, start, pause, move]);

  // Swipes: the move fires as soon as the finger has travelled far enough,
  // without waiting for it to lift.
  const touch = useRef<{ id: number; x: number; y: number; done: boolean } | null>(null);
  function onPointerDown(e: React.PointerEvent) {
    touch.current = { id: e.pointerId, x: e.clientX, y: e.clientY, done: false };
  }
  function onPointerMove(e: React.PointerEvent) {
    const t = touch.current;
    if (!t || t.done || t.id !== e.pointerId || screen !== "running") return;
    const dx = e.clientX - t.x;
    const dy = e.clientY - t.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE) return;
    t.done = true;
    if (Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? "left" : "right");
    else move(dy < 0 ? "jump" : "slide");
  }
  function onPointerUp() {
    touch.current = null;
  }

  // Messages fade by themselves.
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2200);
    return () => window.clearTimeout(id);
  }, [toast]);

  const hint = screen === "running" && hud?.hint ? HINTS[hud.hint] : null;
  const playing = screen === "running" || screen === "paused";

  return (
    <div
      className="run-screen"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <canvas ref={canvasRef} className="run-canvas" aria-label="Feather Run game" />

      {playing && hud ? (
        <div className="run-hud">
          <div className="run-hud-row">
            <span className="run-hearts" aria-label={`${hud.hearts} hearts left`}>
              {[0, 1, 2].map((i) => (
                <FpIcon key={i} name="heart" size={26} className={i < hud.hearts ? "is-full" : "is-empty"} />
              ))}
            </span>
            <span className="run-score">
              <span className="run-chip">
                <FpIcon name="feather" size={20} />
                {hud.feathers}
              </span>
              <span className="run-chip is-distance">{hud.distance} m</span>
            </span>
            <button type="button" className="run-pause" onClick={pause} onPointerDown={(e) => e.stopPropagation()} aria-label="Pause">
              <Pause aria-hidden className="h-5 w-5" />
            </button>
          </div>
          <div className="run-word" aria-label={`Spell ${hud.word}`}>
            {hud.word.split("").map((letter, i) => (
              <span key={`${hud.word}-${i}`} className={`run-letter ${i < hud.lettersGot ? "is-got" : ""}`}>
                {letter}
              </span>
            ))}
          </div>
          {hud.flying > 0 ? (
            <div className="run-fly" aria-hidden>
              <span style={{ width: `${Math.min(100, (hud.flying / 6.5) * 100)}%` }} />
            </div>
          ) : null}
        </div>
      ) : null}

      {hint ? (
        <div className="run-hint" role="status">
          <span className="run-hint-arrow" aria-hidden>
            {hint.arrow}
          </span>
          {hint.text}
        </div>
      ) : null}
      {toast && playing ? (
        <div key={toast.id} className="run-toast" role="status">
          {toast.text}
        </div>
      ) : null}
      {debug ? <div className="run-debug">{debug}</div> : null}

      {screen === "loading" ? <div className="run-card is-plain">Getting the forest trail ready…</div> : null}

      {screen === "failed" ? (
        <div className="run-card">
          <h1>Feather Run</h1>
          <p>This device could not start the 3D view. Try again in Chrome, or on a newer phone.</p>
          <Link href="/" className="run-btn is-ghost">
            <Home aria-hidden className="h-5 w-5" /> Back home
          </Link>
        </div>
      ) : null}

      {screen === "ready" ? (
        <div className="run-card is-start">
          <span className="run-kicker">Ms. Feather Pop in</span>
          <h1>Feather Run</h1>
          <p className="run-tag">Run the trail through Feather Forest. Catch feathers and spell the magic words!</p>
          <ul className="run-how" aria-label="How to play: swipe sideways to change lane, up to jump, down to slide">
            <li><b>↔</b> lanes</li>
            <li><b>↑</b> jump</li>
            <li><b>↓</b> slide</li>
          </ul>
          <button type="button" className="run-btn is-go" onClick={start} onPointerDown={(e) => e.stopPropagation()}>
            <Play aria-hidden className="h-6 w-6 fill-current" /> Run!
          </button>
          <Link href="/" className="run-link" onPointerDown={(e) => e.stopPropagation()}>
            Back home
          </Link>
        </div>
      ) : null}

      {screen === "paused" ? (
        <div className="run-card">
          <h1>Paused</h1>
          <button type="button" className="run-btn is-go" onClick={resume} onPointerDown={(e) => e.stopPropagation()}>
            <Play aria-hidden className="h-6 w-6 fill-current" /> Keep running
          </button>
          <Link href="/" className="run-btn is-ghost" onPointerDown={(e) => e.stopPropagation()}>
            <Home aria-hidden className="h-5 w-5" /> Back home
          </Link>
        </div>
      ) : null}

      {screen === "over" && result ? (
        <div className="run-card">
          <span className="run-kicker">{result.isBest ? "New best run!" : "Great run!"}</span>
          <h1>{result.distance} m</h1>
          <ul className="run-stats">
            <li>
              <FpIcon name="feather" size={24} />
              <b>+{result.reward}</b> {result.reward === 1 ? "feather" : "feathers"}
              <small>{result.caught} caught on the road</small>
            </li>
            <li>
              <FpIcon name="letter" size={24} />
              <b>{result.words.length}</b> {result.words.length === 1 ? "word" : "words"}
              {result.words.length ? <small>{result.words.join(" · ")}</small> : null}
            </li>
            <li>
              <FpIcon name="trophy" size={24} />
              Best <b>{result.best} m</b>
            </li>
          </ul>
          <button type="button" className="run-btn is-go" onClick={start} onPointerDown={(e) => e.stopPropagation()}>
            <RotateCcw aria-hidden className="h-5 w-5" /> Run again
          </button>
          <Link href="/" className="run-btn is-ghost" onPointerDown={(e) => e.stopPropagation()}>
            <Home aria-hidden className="h-5 w-5" /> Back home
          </Link>
        </div>
      ) : null}
    </div>
  );
}
