// Leaderboards — computed from every family's Clerk metadata (no DB).
//
// 1) Weekly Word Race (everyone is listed): words found Mon–Sun across all
//    games. Every Monday the finished week is "settled": children in the top
//    3 get a feather gift (WEEKLY_PRIZES) + a celebration card on Home — but
//    ONLY if their family is a member; a free player in the top 3 keeps the
//    place and gets no gift. Free families cannot see ranks (the page shows
//    "Subscribe to view your current rank" instead). Settlement
//    is triggered by Vercel Cron (/api/cron/weekly-leaderboard) and can be
//    run by the owner from /leaderboard as a fallback. Idempotent: settled
//    weeks are recorded on the owner account (privateMetadata.leaderboardHistory).
// 2) Monthly Park Hunt (everyone): words found by scanning station QRs.
// 3) Letter Pop (everyone is listed), two views, neither resets:
//    points = every point ever scored, added up; best = the best single round.
//
// Only child nicknames + avatars are shown publicly.

import "server-only";
import { clerkClient } from "@clerk/nextjs/server";
import type { User } from "@clerk/nextjs/server";
import type { ChildProfile, ChildProgress, LeaderboardWin } from "@/lib/child-profile";
import { defaultChildProgress, letterPopTotal } from "@/lib/child-profile";
import { isMemberActive, type Membership } from "@/lib/membership";
import { getOwnerUserId, isOwnerUser } from "@/lib/owner";
import { weekKey } from "@/lib/park-hunt";

/** Feather gifts for the weekly top 3 (1st, 2nd, 3rd). */
export const WEEKLY_PRIZES = [100, 60, 30] as const;
const HISTORY_WEEKS = 4;

export interface BoardEntry {
  userId: string;
  childId: string;
  nickname: string;
  avatar?: string;
  score: number;
  /** Is this child's family a paying member right now? Only members win gifts. */
  member: boolean;
  /** Small second line under the name (e.g. "Best round 48"). */
  note?: string;
}

export interface SettledWeek {
  week: string;
  settledAt: number;
  /** `feathers` is 0 for a free player who placed (no gift). */
  winners: { userId: string; childId: string; nickname: string; avatar?: string; words: number; place: 1 | 2 | 3; feathers: number }[];
}

export function monthKeyOf(d: Date = new Date()): string {
  return `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, "0")}`;
}
export function currentWeekKey(): string {
  return weekKey();
}
export function previousWeekKey(now: Date = new Date()): string {
  return weekKey(new Date(now.getTime() - 7 * 86_400_000));
}

/** Days left in the week starting `week` (a Monday), counting today. It ends when Sunday does. */
export function daysLeftInWeek(week: string, now: Date = new Date()): number {
  const end = new Date(`${week}T00:00:00`);
  end.setDate(end.getDate() + 7);
  return Math.max(1, Math.ceil((end.getTime() - now.getTime()) / 86_400_000));
}

export function monthLabel(month: string): string {
  return new Date(`${month}-15T12:00:00`).toLocaleDateString("en-US", { month: "long" });
}

/** Words a child found in `week` (reads the rolled-over prevWeek too). */
export function wordsInWeek(p: ChildProgress, week: string): number {
  if (p.weekKey === week) return p.wordsThisWeek ?? 0;
  if (p.prevWeek?.key === week) return p.prevWeek.words;
  return 0;
}

// ---------------------------------------------------------------------------
// Scan all families. Cached briefly per server instance so a busy page
// doesn't page through Clerk on every request.

export interface Family {
  userId: string;
  /** The platform owner: never on the boards, but can play Letter Pop challenges. */
  owner: boolean;
  member: boolean;
  children: ChildProfile[];
  progress: Record<string, ChildProgress>;
  /** Raw privateMetadata.letterPopDuels — parsed by letter-pop-duel.ts. */
  duels: unknown;
  /** Raw privateMetadata.push (daily reminder devices) — parsed by push.ts. */
  push: unknown;
}

let cache: { at: number; all: Family[] } | null = null;
const TTL_MS = 60_000;

function toFamily(u: User): Family | null {
  const children = (Array.isArray(u.publicMetadata?.children) ? u.publicMetadata.children : []) as ChildProfile[];
  if (!children.length) return null;
  const owner = isOwnerUser(u);
  const m = (u.publicMetadata?.membership ?? { status: "none" }) as Membership;
  return {
    userId: u.id,
    owner,
    member: owner || isMemberActive({ ...m, status: m.status ?? "none" }),
    children,
    progress: (u.privateMetadata?.childProgress ?? {}) as Record<string, ChildProgress>,
    duels: u.privateMetadata?.letterPopDuels,
    push: u.privateMetadata?.push,
  };
}

/** Every account with at least one child — the owner included. */
export async function loadAllFamilies(fresh = false): Promise<Family[]> {
  if (!fresh && cache && Date.now() - cache.at < TTL_MS) return cache.all;
  const client = await clerkClient();
  const all: Family[] = [];
  for (let offset = 0; offset < 10_000; offset += 500) {
    const { data } = await client.users.getUserList({ limit: 500, offset });
    for (const u of data) {
      const f = toFamily(u);
      if (f) all.push(f);
    }
    if (data.length < 500) break;
  }
  cache = { at: Date.now(), all };
  return all;
}

/** Forget the cached scan (after a write other pages should see right away). */
export function forgetFamilies(): void {
  cache = null;
}

/** The families that compete on the boards (the owner runs the platform, doesn't compete). */
async function loadFamilies(fresh = false): Promise<Family[]> {
  return (await loadAllFamilies(fresh)).filter((f) => !f.owner);
}

/**
 * The person looking at a board, with their own progress read fresh for this
 * request. The scan of all families is cached for a minute, so without this a
 * child who just finished a round could open the board and not see it counted.
 */
export interface Viewer {
  userId: string;
  progress: Record<string, ChildProgress>;
}

function withViewer(families: Family[], me?: Viewer | null): Family[] {
  if (!me) return families;
  return families.map((f) => (f.userId === me.userId ? { ...f, progress: me.progress } : f));
}

function rank(entries: BoardEntry[]): BoardEntry[] {
  return entries
    .filter((e) => e.score > 0)
    .sort((a, b) => b.score - a.score || a.nickname.localeCompare(b.nickname));
}

/** Weekly Word Race — every family's children. (Only members can win the gifts: see settleWeek.) */
export async function weeklyBoard(week = currentWeekKey(), fresh = false, me?: Viewer | null): Promise<BoardEntry[]> {
  const families = withViewer(await loadFamilies(fresh), me);
  return rank(
    families.flatMap((f) =>
      f.children.map((c) => ({
        userId: f.userId,
        childId: c.id,
        nickname: c.nickname,
        avatar: c.avatar,
        member: f.member,
        score: wordsInWeek(f.progress[c.id] ?? defaultChildProgress, week),
      })),
    ),
  );
}

export type LetterPopRanking = "points" | "best";

/**
 * Letter Pop leaderboard. "points": all the points each child has ever
 * scored, added up round after round. "best": their best single round.
 * Neither resets. Each row carries the other number as a small note.
 */
export async function letterPopBoard(by: LetterPopRanking = "points", me?: Viewer | null): Promise<BoardEntry[]> {
  const families = withViewer(await loadFamilies(), me);
  return rank(
    families.flatMap((f) =>
      f.children.map((c) => {
        const p = f.progress[c.id];
        const best = p?.letterPopBest ?? 0;
        const total = letterPopTotal(p);
        return {
          userId: f.userId,
          childId: c.id,
          nickname: c.nickname,
          avatar: c.avatar,
          member: f.member,
          score: by === "best" ? best : total,
          note:
            by === "best"
              ? `${total.toLocaleString("en-US")} points in all`
              : best > 0
                ? `Best round ${best.toLocaleString("en-US")}`
                : undefined,
        };
      }),
    ),
  );
}

/** Monthly Park Hunt — every family. */
export async function monthlyParkHuntBoard(month = monthKeyOf(), me?: Viewer | null): Promise<BoardEntry[]> {
  const families = withViewer(await loadFamilies(), me);
  return rank(
    families.flatMap((f) =>
      f.children.map((c) => {
        const p = f.progress[c.id];
        return {
          userId: f.userId,
          childId: c.id,
          nickname: c.nickname,
          avatar: c.avatar,
          member: f.member,
          score: p?.parkHuntMonthKey === month ? p.parkHuntThisMonth ?? 0 : 0,
        };
      }),
    ),
  );
}

// ---------------------------------------------------------------------------
// Settlement history (owner account).

async function readHistory(): Promise<{ ownerId: string | null; history: SettledWeek[] }> {
  const ownerId = await getOwnerUserId();
  if (!ownerId) return { ownerId: null, history: [] };
  const client = await clerkClient();
  const owner = await client.users.getUser(ownerId);
  const h = owner.privateMetadata?.leaderboardHistory;
  return { ownerId, history: Array.isArray(h) ? (h as SettledWeek[]) : [] };
}

export async function getLeaderboardHistory(): Promise<SettledWeek[]> {
  try {
    return (await readHistory()).history;
  } catch {
    return [];
  }
}

/**
 * Award the top 3 of `week` (default: last week). Free players are ranked
 * like everyone else but get no gift, and the gift does not pass down to the
 * next member. Safe to call repeatedly —
 * a week is only ever settled once. The settled marker is written BEFORE
 * feathers are handed out so a second concurrent call can't double-award.
 */
export async function settleWeek(
  week = previousWeekKey(),
): Promise<{ ok: true; alreadySettled: boolean; result: SettledWeek } | { ok: false; reason: string }> {
  if (week >= currentWeekKey()) return { ok: false, reason: "That week hasn't finished yet." };
  const { ownerId, history } = await readHistory();
  if (!ownerId) return { ok: false, reason: "No owner account found to record results." };
  const existing = history.find((h) => h.week === week);
  if (existing) return { ok: true, alreadySettled: true, result: existing };

  const top = (await weeklyBoard(week, true)).slice(0, 3);
  const result: SettledWeek = {
    week,
    settledAt: Date.now(),
    winners: top.map((e, i) => ({
      userId: e.userId,
      childId: e.childId,
      nickname: e.nickname,
      avatar: e.avatar,
      words: e.score,
      place: (i + 1) as 1 | 2 | 3,
      feathers: e.member ? WEEKLY_PRIZES[i] : 0,
    })),
  };

  const client = await clerkClient();
  // 1) Claim the week.
  const owner = await client.users.getUser(ownerId);
  await client.users.updateUserMetadata(ownerId, {
    privateMetadata: {
      ...owner.privateMetadata,
      leaderboardHistory: [result, ...history].slice(0, HISTORY_WEEKS),
    },
  });

  // 2) Hand out the feather gifts.
  for (const w of result.winners) {
    if (w.feathers <= 0) continue; // free player: keeps the place, no gift
    try {
      const u = await client.users.getUser(w.userId);
      const map = (u.privateMetadata?.childProgress ?? {}) as Record<string, ChildProgress>;
      const prev = map[w.childId] ?? defaultChildProgress;
      const win: LeaderboardWin = { week, place: w.place, words: w.words, feathers: w.feathers, at: Date.now(), seen: false };
      map[w.childId] = {
        ...prev,
        featherPop: (prev.featherPop ?? 0) + w.feathers,
        leaderboardWins: [win, ...(prev.leaderboardWins ?? [])].slice(0, 20),
      };
      await client.users.updateUserMetadata(w.userId, {
        privateMetadata: { ...u.privateMetadata, childProgress: map },
      });
    } catch (err) {
      console.warn("[leaderboard] award failed", w, err);
    }
  }
  cache = null;
  return { ok: true, alreadySettled: false, result };
}
