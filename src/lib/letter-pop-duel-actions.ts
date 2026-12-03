"use server";

// Server actions for the Letter Pop Challenge — see letter-pop-duel.ts for how
// it is stored. Every write goes to the caller's OWN account, as a partial
// update: Clerk deep-merges metadata, so only the keys named here change and a
// key set to null is removed.

import { revalidatePath } from "next/cache";
import { clerkClient } from "@clerk/nextjs/server";
import { forgetFamilies, loadAllFamilies, type Family } from "@/lib/leaderboard";
import {
  KEEP_DUELS,
  MAX_WAITING,
  buildLobby,
  getDuelViewer,
  readDuels,
  type DuelPlayer,
  type DuelViewer,
  type OpenChallenge,
} from "@/lib/letter-pop-duel";
import { countWords, rollGrid } from "@/lib/letter-pop-grid";
import { isDictWord } from "@/lib/wordshake-dict";

export type ChallengeRound =
  /** No board is waiting: you set one for a challenger. */
  | { kind: "host"; grid: string }
  /** You take on a waiting board. */
  | { kind: "join"; key: string; grid: string; opponent: DuelPlayer };
export type StartResult = { ok: true; round: ChallengeRound } | { ok: false; reason: string };
export type FinishInput =
  | { kind: "host"; grid: string; score: number; words: number }
  | { kind: "join"; key: string; score: number; words: number };
export type FinishResult =
  | { ok: true; kind: "host"; key: string; myScore: number }
  | { ok: true; kind: "join"; myScore: number; theirScore: number; opponent: DuelPlayer }
  | { ok: false; reason: string };

const GONE = "Someone just took that board. Pick another one!";

async function saveDuels(userId: string, patch: Record<string, unknown>): Promise<void> {
  const client = await clerkClient();
  await client.users.updateUserMetadata(userId, { privateMetadata: { letterPopDuels: patch } });
}

/** Null out everything but the newest `keep` records, so the lists stay small. */
function dropOld(map: Record<string, { t: number }>, keep: number): Record<string, null> {
  const old = Object.entries(map)
    .sort((a, b) => b[1].t - a[1].t)
    .slice(Math.max(0, keep));
  return Object.fromEntries(old.map(([k]) => [k, null]));
}

/** Roll a few boards and keep the one with the most words on it. */
function rollDuelGrid(): string {
  let best = "";
  let bestWords = -1;
  for (let i = 0; i < 6; i++) {
    const g = rollGrid().grid;
    const n = countWords(g, isDictWord);
    if (n > bestWords) {
      best = g.join("");
      bestWords = n;
    }
  }
  return best;
}

type Ready = DuelViewer & { child: NonNullable<DuelViewer["child"]> };
async function readyViewer(): Promise<{ ok: true; v: Ready } | { ok: false; reason: string }> {
  const v = await getDuelViewer();
  if (!v) return { ok: false, reason: "Please sign in first." };
  if (!v.member) return { ok: false, reason: "Challenges are for members." };
  if (!v.child) return { ok: false, reason: "Pick an explorer first." };
  return { ok: true, v: v as Ready };
}

async function take(v: Ready, all: Family[], o: OpenChallenge): Promise<StartResult> {
  const host = all.find((f) => f.userId === o.host);
  const board = host ? readDuels(host.duels).hosted[o.key] : undefined;
  if (!board) return { ok: false, reason: GONE };
  // Registering the attempt BEFORE handing out the letters is what makes it
  // one go: the board is now marked as taken by this explorer.
  await saveDuels(v.userId, {
    joined: {
      ...dropOld(v.store.joined, KEEP_DUELS - 1),
      [o.key]: {
        h: o.host,
        c: v.child.id,
        t: Date.now(),
        hn: o.player.nickname,
        ...(o.player.avatar ? { ha: o.player.avatar } : {}),
        hs: board.s,
      },
    },
  });
  forgetFamilies();
  return { ok: true, round: { kind: "join", key: o.key, grid: board.g, opponent: o.player } };
}

/** "Find a challenger": take the board that has waited longest, or set a new one. */
export async function startChallengeAction(): Promise<StartResult> {
  const r = await readyViewer();
  if (!r.ok) return r;
  const { v } = r;
  const all = await loadAllFamilies(true);
  const lobby = buildLobby(all, { userId: v.userId, childId: v.child.id, store: v.store });
  if (lobby.open.length) return take(v, all, lobby.open[0]);
  if (lobby.waitingCount >= MAX_WAITING) {
    return { ok: false, reason: "Your boards are still waiting for a challenger. Check back soon!" };
  }
  return { ok: true, round: { kind: "host", grid: rollDuelGrid() } };
}

/** Take on one particular waiting board. */
export async function joinChallengeAction(host: string, key: string): Promise<StartResult> {
  if (typeof host !== "string" || typeof key !== "string") return { ok: false, reason: GONE };
  const r = await readyViewer();
  if (!r.ok) return r;
  const { v } = r;
  const all = await loadAllFamilies(true);
  const lobby = buildLobby(all, { userId: v.userId, childId: v.child.id, store: v.store });
  const o = lobby.open.find((x) => x.host === host && x.key === key);
  if (!o) return { ok: false, reason: GONE };
  return take(v, all, o);
}

const clamp = (n: number, max: number) => (Number.isFinite(n) ? Math.max(0, Math.min(max, Math.floor(n))) : 0);

/** The two minutes are up: store the score (and, for a new board, the board). */
export async function finishChallengeAction(input: FinishInput): Promise<FinishResult> {
  const r = await readyViewer();
  if (!r.ok) return r;
  const { v } = r;
  const score = clamp(input.score, 9999);
  const words = clamp(input.words, 300);
  const now = Date.now();

  if (input.kind === "host") {
    if (typeof input.grid !== "string" || !/^[A-Z]{16}$/.test(input.grid)) {
      return { ok: false, reason: "That board could not be saved." };
    }
    const key = `${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    await saveDuels(v.userId, {
      hosted: {
        ...dropOld(v.store.hosted, KEEP_DUELS - 1),
        [key]: { c: v.child.id, g: input.grid, s: score, w: words, t: now },
      },
    });
    forgetFamilies();
    revalidatePath("/play/challenge");
    return { ok: true, kind: "host", key, myScore: score };
  }

  const j = typeof input.key === "string" ? v.store.joined[input.key] : undefined;
  if (!j || j.c !== v.child.id) return { ok: false, reason: "That challenge was not found." };
  const opponent: DuelPlayer = { nickname: j.hn, avatar: j.ha };
  // Already finished (a double send): the first score stands.
  if (j.d != null) return { ok: true, kind: "join", myScore: j.s ?? 0, theirScore: j.hs, opponent };
  await saveDuels(v.userId, { joined: { [input.key]: { s: score, w: words, d: now } } });
  forgetFamilies();
  revalidatePath("/play/challenge");
  return { ok: true, kind: "join", myScore: score, theirScore: j.hs, opponent };
}

/** The lobby was opened: results up to `upTo` no longer count as new. */
export async function markChallengesSeenAction(upTo: number): Promise<void> {
  const v = await getDuelViewer();
  if (!v || !Number.isFinite(upTo)) return;
  const seen = Math.min(Math.floor(upTo), Date.now());
  if (seen <= v.store.seen) return;
  await saveDuels(v.userId, { seen });
  revalidatePath("/play");
}
