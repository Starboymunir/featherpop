"use client";

import { LETTER_POP_WORDS_PER_FEATHER } from "@/lib/feather-rewards";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Feather, Home, RefreshCw, Sparkles, Timer, Volume2, VolumeX } from "lucide-react";
import { FpIcon } from "@/components/FpIcon";
import {
  buzz,
  childCheer,
  childOoh,
  ding,
  fanfare,
  isMusicEnabled,
  jingle,
  pop,
  setMusicEnabled,
  startMusic,
  stopMusic,
  tick,
  unlockVoiceClips,
  urgentTick,
} from "@/lib/audio";
import { isDictWord } from "@/lib/wordshake-dict";
import { GRID_SIZE, rollGrid } from "@/lib/letter-pop-grid";
import {
  awardFeatherPopAction,
  recordLetterPopScoreAction,
  recordWordsFoundAction,
} from "@/lib/child-progress-actions";
import type { EggColor, HatchedEntry } from "@/lib/child-profile";
import { EggHatchReveal } from "@/components/eggs/EggHatchReveal";
import { EggCrackReveal } from "@/components/eggs/EggCrackReveal";
import { GoldenFeatherReveal } from "@/components/progress/GoldenFeatherReveal";
import { LevelUpReveal } from "@/components/progress/LevelUpReveal";
import { useNavGuard } from "@/lib/use-nav-guard";
import { Mascot, MascotMood } from "@/components/Mascot";

const ROUND_SECONDS = 120;

function scoreFor(word: string) {
  const n = word.length;
  if (n < 2) return 0;
  if (n === 2) return 1;
  if (n === 3) return 1;
  if (n === 4) return 2;
  if (n === 5) return 4;
  if (n === 6) return 6;
  if (n === 7) return 10;
  return 11 + (n - 7) * 2;
}

// Consecutive correct words build a climbing points multiplier (1× → 4×).
function comboMultiplier(combo: number): number {
  return Math.min(4, 1 + Math.floor(Math.max(0, combo - 1) / 2));
}

// Feathers are simple + understandable: a feather for every word (the rate is
// set with the other games' in lib/feather-rewards). Points (the score) are
// separate and drive the high score.
const WORDS_PER_FEATHER = LETTER_POP_WORDS_PER_FEATHER;
// Session sub-goal: every NEST_SIZE words "fills a nest" — a quick celebration
// beat (points + fanfare), NOT a feather bonus.
const NEST_SIZE = 5;

function areAdjacent(a: number, b: number) {
  const ra = Math.floor(a / GRID_SIZE);
  const ca = a % GRID_SIZE;
  const rb = Math.floor(b / GRID_SIZE);
  const cb = b % GRID_SIZE;
  return Math.abs(ra - rb) <= 1 && Math.abs(ca - cb) <= 1 && a !== b;
}

/**
 * A Letter Pop Challenge round (see lib/letter-pop-duel.ts): the board is
 * fixed, so both players get the same letters, and everything random is
 * switched off (no lucky words, no new board, one go).
 */
export interface DuelRound {
  /** The 16 letters of the shared board, row by row. */
  grid: string;
  /** Who set the board. Absent when you are the one setting it. */
  opponent?: { nickname: string; avatar?: string };
  /** Called once when the two minutes are up. */
  onFinish: (score: number, words: number) => void;
}

export function Wordshake({
  keyWord,
  initialBest = 0,
  initialPoints = 0,
  duel,
  challengeNews = 0,
}: {
  keyWord?: string;
  initialBest?: number;
  /** All-time Letter Pop points so far (the points leaderboard). */
  initialPoints?: number;
  duel?: DuelRound;
  /** Unseen challenge results — shown on the "Challenge a player" button. */
  challengeNews?: number;
} = {}) {
  const router = useRouter();
  const duelGrid = duel?.grid;
  const onDuelFinish = duel?.onFinish;
  const initial = useMemo(
    () => (duelGrid ? { grid: duelGrid.split(""), seededPath: undefined } : rollGrid(keyWord)),
    [keyWord, duelGrid],
  );
  const [grid, setGrid] = useState<string[]>(initial.grid);
  const [keyWordPath, setKeyWordPath] = useState<number[] | undefined>(
    initial.seededPath,
  );
  const [path, setPath] = useState<number[]>([]);
  const [found, setFound] = useState<{ word: string; points: number }[]>([]);
  const [secondsLeft, setSecondsLeft] = useState(ROUND_SECONDS);
  // Don't auto-start — show the PLAY entry screen first so the AudioContext
  // can unlock on the user's tap (browsers block auto-play music + ticks).
  const [running, setRunning] = useState(false);
  const [showIntro, setShowIntro] = useState(true);
  const [boardClass, setBoardClass] = useState("");
  const [musicOn, setMusicOn] = useState(true);
  const [gridSeed, setGridSeed] = useState(0);
  const [flyScore, setFlyScore] = useState<{ value: number; key: number } | null>(
    null,
  );
  const [mood, setMood] = useState<MascotMood>("idle");
  const [mascotMessage, setMascotMessage] = useState<string | undefined>();
  const [mascotNudge, setMascotNudge] = useState(0);
  // Visible counter of FeatherPop earned this session — so the kid actually
  // sees the reward land instead of having to navigate to /rewards to
  // confirm the server got it.
  const [sessionPop, setSessionPop] = useState(0);
  // Per-child high score (points). `best` starts from the server value and
  // bumps live when a round beats it. `isNewBest` drives the celebration.
  const [best, setBest] = useState(initialBest);
  const [isNewBest, setIsNewBest] = useState(false);
  // All-time points (the Letter Pop points leaderboard) once the finished
  // round has been saved into them. Null while a round is being played or
  // still saving, so the end-of-round link never shows an old total.
  const [savedTotal, setSavedTotal] = useState<number | null>(null);
  // Combo: consecutive correct words → a climbing multiplier; resets on a
  // genuine wrong guess. Plus a random "lucky word" jackpot for surprise.
  const [combo, setCombo] = useState(0);
  const [luckyFlash, setLuckyFlash] = useState(0);
  const [nestFlash, setNestFlash] = useState(0);
  const hasPlayedRef = useRef(false);
  const scoreHandledRef = useRef(false);
  const [hatched, setHatched] = useState<HatchedEntry | null>(null);
  // Crack milestone the kid just crossed (10/20/30/40 words). Surfaces
  // the EggCrackReveal celebration overlay. Cleared when the kid
  // dismisses it. Hatch (50) takes precedence and renders the
  // EggHatchReveal instead.
  const [crackMilestone, setCrackMilestone] = useState<{
    level: number;
    label: string;
    message: string;
    color: EggColor;
    wordsInEgg: number;
    wordsToHatch: number;
  } | null>(null);
  // 1,000 words this month → the Golden Feather celebration.
  const [goldenFeather, setGoldenFeather] = useState(false);
  // New Explorer Level reached this session.
  const [levelUp, setLevelUp] = useState<number | null>(null);
  const pendingAwardsRef = useRef(0);
  const refreshTimerRef = useRef<number | null>(null);
  // Batching state for the persist flow — see acceptWord() comment.
  const pendingWordsRef = useRef(0);
  const pendingBonusRef = useRef(0);
  const flushTimerRef = useRef<number | null>(null);
  const awardChainRef = useRef<Promise<void>>(Promise.resolve());
  const cellRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const boardRef = useRef<HTMLDivElement | null>(null);
  const [boardSize, setBoardSize] = useState({ w: 0, h: 0 });
  const [linePx, setLinePx] = useState<{ x: number; y: number }[]>([]);

  useEffect(() => setMusicOn(isMusicEnabled()), []);

  /**
   * Flush any pending word/bonus batch RIGHT NOW. Returns a promise so
   * callers can await the persist before navigating. Race-safe via
   * awardChainRef — the chain queues this flush after any prior one.
   */
  const flushAwards = useCallback(async (): Promise<void> => {
    if (flushTimerRef.current !== null) {
      window.clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    const words = pendingWordsRef.current;
    const bonus = pendingBonusRef.current;
    pendingWordsRef.current = 0;
    pendingBonusRef.current = 0;
    if (words === 0 && bonus === 0) {
      // Still await the prior chain so callers know nothing's in flight.
      try {
        await awardChainRef.current;
      } catch {
        /* prior chain swallowed */
      }
      return;
    }
    awardChainRef.current = awardChainRef.current.then(async () => {
      try {
        if (words > 0) {
          const recRes = await recordWordsFoundAction(words, 0);
          if (recRes?.hatched) setHatched(recRes.hatched);
          else if (recRes?.crackJustCrossed) setCrackMilestone(recRes.crackJustCrossed);
          if (recRes?.goldenFeatherJustEarned) {
            setGoldenFeather(true);
          }
          if (recRes?.leveledUpTo) setLevelUp(recRes.leveledUpTo);
        }
        if (bonus > 0) await awardFeatherPopAction(bonus);
      } catch (err) {
        console.warn("[wordshake] flush failed:", err);
      }
    });
    try {
      await awardChainRef.current;
    } catch {
      /* swallowed */
    }
  }, []);

  // Round end: when the timer hits 0 and `running` flips to false, flush
  // pending awards immediately (don't wait the 500ms debounce). The kid
  // sees their final FeatherPop pill match what's actually persisted.
  useEffect(() => {
    if (running) return;
    void (async () => {
      await flushAwards();
      router.refresh();
    })();
  }, [running, flushAwards, router]);

  // On unmount: flush any pending word/bonus batch BEFORE navigating
  // away. Fire-and-forget since we can't await in cleanup, but it
  // queues through the same chain so the persist is still atomic.
  useEffect(() => {
    return () => {
      void flushAwards();
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
        router.refresh();
      }
    };
  }, [router, flushAwards]);

  useEffect(() => {
    if (musicOn && running) startMusic();
    else stopMusic();
    return () => stopMusic();
  }, [musicOn, running]);

  // True while a celebration overlay is up (hatch or crack). The timer
  // pauses for the duration so the kid isn't penalized for watching
  // their reward animation.
  const paused = !!hatched || !!crackMilestone || goldenFeather || levelUp !== null;

  // Guard browser back + every <Link> click while a round is in
  // progress. Pause-overlay state DOESN'T count as in-progress for
  // navigation — once they've hatched, they've earned their break.
  useNavGuard(running && !paused);

  useEffect(() => {
    if (!running) return;
    if (paused) return; // freeze the clock while the reveal modal is up
    const id = window.setInterval(() => {
      setSecondsLeft((s) => {
        const next = Math.max(0, s - 1);
        if (next === 0) {
          stopMusic();
          fanfare();
          setRunning(false);
          setMood("cheer");
          setMascotMessage("Time! Great spelling, Word Explorer!");
          setMascotNudge((n) => n + 1);
        } else if (next <= 10) urgentTick();
        else if (next % 10 === 0) tick();
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, paused]);

  const builtWord = useMemo(() => path.map((i) => grid[i]).join(""), [path, grid]);
  const totalPoints = useMemo(
    () => found.reduce((s, w) => s + w.points, 0),
    [found],
  );
  const wordCount = found.length;

  // When a round ends (timer hit 0 → running flips false) AND the kid
  // actually played it, record the score and update the high score.
  useEffect(() => {
    if (running) {
      scoreHandledRef.current = false;
      return;
    }
    if (!hasPlayedRef.current || scoreHandledRef.current) return;
    scoreHandledRef.current = true;
    onDuelFinish?.(totalPoints, wordCount);
    (async () => {
      const res = await recordLetterPopScoreAction(totalPoints).catch(
        () => null,
      );
      if (res) {
        setBest(res.best);
        setIsNewBest(res.isNewBest);
        setSavedTotal(res.total);
        if (res.isNewBest && totalPoints > 0) {
          childCheer();
        }
      }
    })();
  }, [running, totalPoints, wordCount, onDuelFinish]);

  function tap(idx: number) {
    if (!running) return;
    if (path.length === 0) {
      setPath([idx]);
      ding(660, 80);
      return;
    }
    const last = path[path.length - 1];
    if (idx === last) {
      // toggle off last
      setPath(path.slice(0, -1));
      return;
    }
    if (path.includes(idx)) return; // can't reuse
    if (!areAdjacent(last, idx)) {
      buzz();
      setBoardClass("is-wrong");
      window.setTimeout(() => setBoardClass(""), 380);
      return;
    }
    setPath([...path, idx]);
    ding(660 + path.length * 50, 80);
  }

  function cancel() {
    setPath([]);
  }

  function enter() {
    if (path.length < 2) {
      buzz();
      setBoardClass("is-wrong");
      window.setTimeout(() => setBoardClass(""), 380);
      setMood("hint");
      setMascotMessage("Tap at least two connected letters!");
      setMascotNudge((n) => n + 1);
      return;
    }
    const w = builtWord.toUpperCase();
    if (found.some((f) => f.word === w)) {
      buzz();
      setBoardClass("is-wrong");
      window.setTimeout(() => setBoardClass(""), 380);
      setMood("oops");
      setMascotMessage(`You already found "${w}".`);
      setMascotNudge((n) => n + 1);
      return;
    }
    if (!isDictWord(w)) {
      buzz();
      setCombo(0); // a genuine wrong guess breaks the streak
      setBoardClass("is-wrong");
      window.setTimeout(() => setBoardClass(""), 380);
      setMood("oops");
      setMascotMessage(`"${w}" isn't a word — try another!`);
      setMascotNudge((n) => n + 1);
      return;
    }
    const isMagic = !!(keyWord && w === keyWord.toUpperCase());
    const nextCombo = combo + 1;
    setCombo(nextCombo);
    const mult = comboMultiplier(nextCombo);
    // ~1 in 6 non-magic words is a surprise "lucky" jackpot (3×). Never in a
    // challenge: luck must not decide who wins on the same board.
    const isLucky = !duelGrid && !isMagic && Math.random() < 0.16;
    const base = scoreFor(w);
    const pts = base * mult * (isLucky ? 3 : 1);
    // Nest sub-goal: does this word complete a nest of NEST_SIZE?
    const foundCountAfter = found.length + 1;
    const nestComplete = foundCountAfter % NEST_SIZE === 0;

    setFound((arr) => [{ word: w, points: pts }, ...arr]);
    setPath([]);
    setBoardClass(isLucky ? "is-lucky" : "is-win");
    window.setTimeout(() => setBoardClass(""), 380);
    setFlyScore({ value: pts, key: Date.now() });
    window.setTimeout(() => setFlyScore(null), 950);
    pop();
    // Jingle climbs with word length AND combo, so streaks sound like they rise.
    jingle(w.length - 3 + Math.min(6, nextCombo));
    if (isLucky) setLuckyFlash(Date.now());

    // ONE cheer per word (fanfare already includes a cheer, so don't double).
    if (isLucky) {
      fanfare();
    } else if (isMagic) {
      childCheer();
    } else if (pts >= 4) {
      childCheer();
    } else {
      childOoh();
    }

    if (nestComplete) {
      setNestFlash(Date.now());
      fanfare();
    }

    // FEATHERS: a feather a word (WORDS_PER_FEATHER). Explained on the intro.
    const featherDelta =
      Math.floor(foundCountAfter / WORDS_PER_FEATHER) -
      Math.floor(found.length / WORDS_PER_FEATHER);

    if (isLucky) {
      setMood("wow");
      setMascotMessage(`LUCKY WORD! "${w}" — +${pts} points!`);
    } else if (isMagic) {
      setMood("wow");
      setMascotMessage(`MAGIC WORD! "${w}" — +${pts} points!`);
    } else if (mult >= 2) {
      setMood("wow");
      setMascotMessage(`${mult}× combo! "${w}" — +${pts} points!`);
    } else if (w.length >= 5 || base >= 6) {
      setMood("wow");
      setMascotMessage(`Big word! "${w}" — +${pts} points!`);
    } else {
      setMood("cheer");
      setMascotMessage(featherDelta > 0 ? `"${w}" — +1 feather, +${pts} points!` : `"${w}" — +${pts} points!`);
    }
    setMascotNudge((n) => n + 1);

    // EVERY accepted word advances the egg (recorded, batched) and earns
    // feathers at the shared rate (featherDelta is 0 or 1). Points are the
    // separate score number. Show the feather RIGHT NOW (optimistic).
    if (featherDelta > 0) {
      setSessionPop((n) => n + featherDelta);
      pendingAwardsRef.current += featherDelta;
    }
    // Batch per-word calls in a short window — firing per word causes
    // lost-update races on Clerk metadata. pendingWordsRef = egg words,
    // pendingBonusRef = milestone feathers.
    pendingWordsRef.current += 1;
    pendingBonusRef.current += featherDelta;

    if (flushTimerRef.current !== null) {
      window.clearTimeout(flushTimerRef.current);
    }
    flushTimerRef.current = window.setTimeout(() => {
      const words = pendingWordsRef.current;
      const bonusTotal = pendingBonusRef.current;
      pendingWordsRef.current = 0;
      pendingBonusRef.current = 0;
      flushTimerRef.current = null;

      awardChainRef.current = awardChainRef.current.then(async () => {
        try {
          if (words > 0) {
            // feathers=0: egg/word progress only. Feathers come from the
            // 5-word milestone via awardFeatherPopAction below.
            const recRes = await recordWordsFoundAction(words, 0);
            if (recRes?.hatched) setHatched(recRes.hatched);
            else if (recRes?.crackJustCrossed) setCrackMilestone(recRes.crackJustCrossed);
            if (recRes?.goldenFeatherJustEarned) {
              setGoldenFeather(true);
            }
            if (recRes?.leveledUpTo) setLevelUp(recRes.leveledUpTo);
          }
          if (bonusTotal > 0) await awardFeatherPopAction(bonusTotal);
        } catch (err) {
          console.warn("[wordshake] award failed:", err);
        }
      });

      // Refresh the layout once after the chain settles so BrandBar /
      // /rewards / HomeStats pick up the new total.
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
      }
      refreshTimerRef.current = window.setTimeout(() => {
        router.refresh();
        refreshTimerRef.current = null;
        pendingAwardsRef.current = 0;
      }, 1200);
    }, 500);
  }

  function newGame() {
    const fresh = rollGrid(keyWord);
    setGrid(fresh.grid);
    setKeyWordPath(fresh.seededPath);
    setGridSeed((s) => s + 1);
    setPath([]);
    setFound([]);
    setCombo(0);
    setSecondsLeft(ROUND_SECONDS);
    setRunning(true);
    hasPlayedRef.current = true;
    setIsNewBest(false);
    setSavedTotal(null);
    setMood("idle");
    setMascotMessage(undefined);
    setMascotNudge((n) => n + 1);
  }

  const mm = Math.floor(secondsLeft / 60);
  const ss = (secondsLeft % 60).toString().padStart(2, "0");
  const timeFlash = secondsLeft <= 10 && running;

  // Compute line points in pixels from actual cell positions so the
  // overlay aligns with cell centers regardless of padding/gap.
  useLayoutEffect(() => {
    const board = boardRef.current;
    if (!board || path.length < 2) {
      setLinePx([]);
      return;
    }
    const boardRect = board.getBoundingClientRect();
    setBoardSize({ w: boardRect.width, h: boardRect.height });
    setLinePx(
      path.map((idx) => {
        const cell = cellRefs.current[idx];
        if (!cell) return { x: 0, y: 0 };
        const r = cell.getBoundingClientRect();
        return {
          x: r.left - boardRect.left + r.width / 2,
          y: r.top - boardRect.top + r.height / 2,
        };
      }),
    );
  }, [path, grid]);

  useEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    const ro = new ResizeObserver(() => {
      const r = board.getBoundingClientRect();
      setBoardSize({ w: r.width, h: r.height });
      setLinePx((prev) =>
        prev.map((_, i) => {
          const cell = cellRefs.current[path[i]];
          if (!cell) return { x: 0, y: 0 };
          const cr = cell.getBoundingClientRect();
          return {
            x: cr.left - r.left + cr.width / 2,
            y: cr.top - r.top + cr.height / 2,
          };
        }),
      );
    });
    ro.observe(board);
    return () => ro.disconnect();
  }, [path]);

  function startGame() {
    setShowIntro(false);
    setRunning(true);
    hasPlayedRef.current = true;
    setIsNewBest(false);
    pop();
    // This tap is the user gesture — prime voice clips so eagle/spider
    // lines play later from non-gesture handlers (iOS Safari rule).
    unlockVoiceClips();
    // Music will start via the existing musicOn effect; the tap unlocks it.
  }

  if (showIntro) {
    return (
      <div className="wordshake-intro">
        <div className="wordshake-intro-card">
          <span className="kicker">
            <Sparkles aria-hidden className="h-4 w-4" />
            Letter Pop
          </span>
          <h2 className="h-display wordshake-intro-title">
            {duel ? (
              <span className="h-gradient">
                {duel.opponent ? `You vs ${duel.opponent.nickname}` : "Set the challenge"}
              </span>
            ) : keyWord ? (
              <>
                Spell <span className="h-gradient">{keyWord}</span>
              </>
            ) : (
              <span className="h-gradient">Build words to earn FeatherPop</span>
            )}
          </h2>
          <p className="wordshake-intro-sub">
            {duel
              ? duel.opponent
                ? `${duel.opponent.nickname} already played this board. Same letters, same 2 minutes. Beat the score!`
                : "Play this board. A member will get the very same letters and try to beat your score."
              : "Tap connected letters to spell words. You have 2 minutes!"}
          </p>
          <ul className="wordshake-intro-rules">
            <li>
              <FpIcon name="letter" size={24} />
              <span>
                Longer words &amp; combos score more <strong>points</strong>
                {duel ? "." : " — chase the high score!"}
              </span>
            </li>
            {duel ? (
              <li>
                <span aria-hidden>⏱️</span>
                <span>
                  You get <strong>one go</strong>. The clock starts when you
                  press Play.
                </span>
              </li>
            ) : (
              <li>
                <FpIcon name="feather" size={24} />
                <span>
                  Every <strong>word</strong> you spell earns{" "}
                  <strong>1 feather</strong>.
                </span>
              </li>
            )}
          </ul>
          {best > 0 && !duel ? (
            <p className="wordshake-best-line">
              <FpIcon name="trophy" size="1.2em" /> Best score: <strong>{best}</strong> — can you beat it?
            </p>
          ) : null}
          <button
            type="button"
            onClick={startGame}
            className="play-button wordshake-intro-play"
            aria-label="Play Letter Pop"
          >
            <span className="play-button-ring" aria-hidden />
            <span className="play-button-ring play-button-ring-2" aria-hidden />
            <span className="play-button-text">PLAY</span>
          </button>
          {!duel && !keyWord ? (
            <Link href="/play/challenge" className="wordshake-challenge-link">
              <FpIcon name="versus" size={24} /> Challenge a player
              {challengeNews > 0 ? (
                <em>{challengeNews} new</em>
              ) : null}
            </Link>
          ) : null}
          {duel ? null : (
            <Link href="/leaderboard?board=letterpop" className="wordshake-board-link">
              <FpIcon name="trophy" size={22} /> Points leaderboard
              {initialPoints > 0 ? <em>{initialPoints.toLocaleString("en-US")} pts</em> : null}
            </Link>
          )}
          {duel ? null : (
            <Link href="/" className="btn btn-ghost btn-sm">
              <Home aria-hidden className="h-4 w-4" />
              Back home
            </Link>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="wordshake">
      {levelUp !== null ? (
        <LevelUpReveal level={levelUp} onClose={() => setLevelUp(null)} />
      ) : goldenFeather ? (
        <GoldenFeatherReveal onClose={() => setGoldenFeather(false)} />
      ) : hatched ? (
        <EggHatchReveal hatched={hatched} onClose={() => setHatched(null)} />
      ) : crackMilestone ? (
        <EggCrackReveal
          {...crackMilestone}
          onClose={() => setCrackMilestone(null)}
        />
      ) : null}
      <section>
        <div className="quest-toolbar mb-3">
          <div className={`timer-pill ${timeFlash ? "is-flash" : ""}`}>
            <Timer aria-hidden className="h-4 w-4" />
            <span>
              {mm}:{ss}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              const next = !musicOn;
              setMusicOn(next);
              setMusicEnabled(next);
              if (next) startMusic();
              else stopMusic();
            }}
            className={`music-pill ${musicOn ? "is-on" : ""}`}
            aria-pressed={musicOn}
          >
            {musicOn ? (
              <Volume2 aria-hidden className="h-4 w-4" />
            ) : (
              <VolumeX aria-hidden className="h-4 w-4" />
            )}
            {musicOn ? "Music" : "Muted"}
          </button>
          <div className="found-pill">
            <Sparkles aria-hidden className="h-4 w-4" />
            {totalPoints} pts
          </div>
          {combo >= 2 ? (
            <div className="combo-pill" aria-live="polite">
              <FpIcon name="fire" size="1.15em" /> {comboMultiplier(combo)}× · {combo} combo
            </div>
          ) : null}
          <div
            className={`nest-pill ${nestFlash ? "is-flash" : ""}`}
            key={`nest-${nestFlash}`}
          >
            <FpIcon name="nest" size="1.15em" /> {found.length % NEST_SIZE}/{NEST_SIZE}
          </div>
          {best > 0 ? (
            <div className="found-pill" title="Your best score">
              <FpIcon name="trophy" size="1.15em" /> {best}
            </div>
          ) : null}
          {sessionPop > 0 ? (
            <div className="featherpop-pill" aria-live="polite">
              <Feather aria-hidden className="h-4 w-4" />
              +{sessionPop} FeatherPop
            </div>
          ) : null}
          {keyWord ? (
            <div
              className={`keyword-pill ${found.some((f) => f.word === keyWord.toUpperCase()) ? "is-found" : ""}`}
            >
              <Sparkles aria-hidden className="h-4 w-4" />
              Goal:&nbsp;<strong>{keyWord.toUpperCase()}</strong>
            </div>
          ) : null}
        </div>

        <div ref={boardRef} className={`shake-board ${boardClass}`}>
          {grid.map((letter, idx) => {
            const sel = path.indexOf(idx);
            const isSel = sel !== -1;
            const isLast = sel === path.length - 1 && isSel;
            const isKeyCell = keyWordPath?.includes(idx) ?? false;
            return (
              <button
                key={`${gridSeed}-${idx}`}
                ref={(el) => {
                  cellRefs.current[idx] = el;
                }}
                type="button"
                onClick={() => tap(idx)}
                disabled={!running}
                className={`shake-cell ${isSel ? "is-selected" : ""} ${
                  isLast ? "is-last" : ""
                } ${isKeyCell ? "is-key" : ""}`}
                style={{ animationDelay: `${idx * 30}ms` }}
                aria-label={`Letter ${letter}${isSel ? `, selected ${sel + 1}` : ""}`}
              >
                {letter}
              </button>
            );
          })}

          {flyScore ? (
            <span key={flyScore.key} className="shake-flyscore">
              +{flyScore.value}
            </span>
          ) : null}

          {luckyFlash ? (
            <span key={luckyFlash} className="shake-lucky-flash">
              <FpIcon name="sparkle" size="1.1em" /> LUCKY! <FpIcon name="sparkle" size="1.1em" />
            </span>
          ) : null}

          {nestFlash ? (
            <span key={`nf-${nestFlash}`} className="shake-lucky-flash shake-nest-flash">
              <FpIcon name="nest" size="1.1em" /> NEST FULL!
            </span>
          ) : null}

          {/* connect-the-dots line overlay */}
          {linePx.length > 1 && boardSize.w > 0 ? (
            <svg
              className="shake-line"
              width={boardSize.w}
              height={boardSize.h}
              viewBox={`0 0 ${boardSize.w} ${boardSize.h}`}
              aria-hidden
            >
              {linePx.slice(1).map((pt, i) => {
                const prev = linePx[i];
                return (
                  <line
                    key={i}
                    x1={prev.x}
                    y1={prev.y}
                    x2={pt.x}
                    y2={pt.y}
                  />
                );
              })}
            </svg>
          ) : null}
        </div>

        {duel ? null : (
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <button type="button" onClick={newGame} className="btn btn-ghost btn-sm">
              <RefreshCw aria-hidden className="h-4 w-4" />
              New game
            </button>
            <Link href="/" className="btn btn-ghost btn-sm">
              <Home aria-hidden className="h-4 w-4" />
              Home
            </Link>
          </div>
        )}
      </section>

      {/* Mobile-only floating action dock — keeps the current word + the
          Cancel/Enter buttons within thumb reach of the grid so the kid
          doesn't have to scroll past the mascot card to submit. */}
      <div
        className={`shake-dock ${path.length > 0 ? "is-active" : ""}`}
        aria-hidden={path.length === 0}
      >
        <div className="shake-dock-word">
          {builtWord.length === 0 ? (
            <em>Tap connected letters…</em>
          ) : (
            builtWord
          )}
        </div>
        <div className="shake-dock-actions">
          <button
            type="button"
            onClick={cancel}
            disabled={path.length === 0}
            className="shake-dock-btn shake-dock-btn-cancel"
            aria-label="Cancel word"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={enter}
            disabled={path.length < 2 || !running}
            className="shake-dock-btn shake-dock-btn-enter"
            aria-label="Enter word"
          >
            Enter
          </button>
        </div>
      </div>

      <aside className="shake-side">
        <Mascot mood={mood} message={mascotMessage} nudge={mascotNudge} />
        <div className="shake-builder">
          {builtWord.length === 0 ? (
            <em>Tap connected letters…</em>
          ) : (
            builtWord
          )}
        </div>

        <div className="shake-actions">
          <button
            type="button"
            onClick={cancel}
            disabled={path.length === 0}
            className="shake-btn shake-btn-cancel"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={enter}
            disabled={path.length < 2 || !running}
            className="shake-btn shake-btn-enter"
          >
            Enter
          </button>
        </div>

        <div className="shake-words" aria-live="polite">
          <div
            className="shake-words-row"
            style={{ color: "rgba(255,255,255,0.6)" }}
          >
            <span>Word</span>
            <span>Points</span>
          </div>
          {found.length === 0 ? (
            <div className="shake-words-row">
              <span style={{ opacity: 0.55 }}>No words yet</span>
              <span style={{ opacity: 0.55 }}>0</span>
            </div>
          ) : (
            found.map((f) => (
              <div key={f.word} className="shake-words-row">
                <span>{f.word}</span>
                <span>{f.points}</span>
              </div>
            ))
          )}
        </div>

        {!running ? (
          <div
            className="rounded-2xl p-3 text-center"
            style={{
              background: "linear-gradient(135deg, var(--gold), #ff9f3a)",
              color: "var(--ink)",
              fontWeight: 800,
            }}
          >
            {isNewBest && totalPoints > 0 ? (
              <div className="wordshake-newbest"><FpIcon name="trophy" size="1.2em" /> NEW HIGH SCORE!</div>
            ) : null}
            Time! You scored <strong>{totalPoints}</strong> points and{" "}
            {sessionPop > 0
              ? `earned ${sessionPop} ${sessionPop === 1 ? "feather" : "feathers"} (${found.length} words).`
              : `found ${found.length} ${found.length === 1 ? "word" : "words"}. Every word is a feather!`}
            {best > 0 ? (
              <div className="mt-1 text-sm font-bold">
                Best score: {best}
              </div>
            ) : null}
            {!duel && savedTotal !== null && savedTotal > 0 ? (
              <Link href="/leaderboard?board=letterpop" className="wordshake-points-link">
                <FpIcon name="trophy" size="1.2em" /> Leaderboard points:{" "}
                <strong>{savedTotal.toLocaleString("en-US")}</strong>
                <span aria-hidden> ›</span>
              </Link>
            ) : null}
            {duel ? null : (
              <div className="mt-2">
                <button
                  type="button"
                  onClick={newGame}
                  className="shake-btn shake-btn-enter w-full"
                >
                  Play again
                </button>
              </div>
            )}
          </div>
        ) : null}
      </aside>
    </div>
  );
}
