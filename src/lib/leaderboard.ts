// Leaderboards — computed from every family's Clerk metadata (no DB).
//
// 1) Weekly Word Race (members only): words found Mon–Sun across all games.
//    Every Monday the finished week is "settled": the top 3 children get a
//    feather gift (WEEKLY_PRIZES) + a celebration card on Home. Settlement
//    is triggered by Vercel Cron (/api/cron/weekly-leaderboard) and can be
//    run by the owner from /leaderboard as a fallback. Idempotent: settled
//    weeks are recorded on the owner account (privateMetadata.leaderboardHistory).
// 2) Monthly Park Hunt (everyone): words found by scanning station QRs.
//
// Only child nicknames + avatars are shown publicly.

import "server-only";
import { clerkClient } from "@clerk/nextjs/server";
import type { User } from "@clerk/nextjs/server";
import type { ChildProfile, ChildProgress, LeaderboardWin } from "@/lib/child-profile";
import { defaultChildProgress } from "@/lib/child-profile";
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
}

export interface SettledWeek {
  week: string;
  settledAt: number;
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

/** Whole days until the week starting `week` (a Monday) ends. */
export function daysLeftInWeek(week: string, now: Date = new Date()): number {
  const end = new Date(`${week}T12:00:00`);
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

interface Family {
  userId: string;
  member: boolean;
  children: ChildProfile[];
  progress: Record<string, ChildProgress>;
}

let cache: { at: number; families: Family[] } | null = null;
const TTL_MS = 60_000;

function toFamily(u: User): Family | null {
  if (isOwnerUser(u)) return null; // the owner runs the platform, doesn't compete
  const children = (Array.isArray(u.publicMetadata?.children) ? u.publicMetadata.children : []) as ChildProfile[];
  if (!children.length) return null;
  const m = (u.publicMetadata?.membership ?? { status: "none" }) as Membership;
  return {
    userId: u.id,
    member: isMemberActive({ status: m.status ?? "none" }),
    children,
    progress: (u.privateMetadata?.childProgress ?? {}) as Record<string, ChildProgress>,
  };
}

async function loadFamilies(fresh = false): Promise<Family[]> {
  if (!fresh && cache && Date.now() - cache.at < TTL_MS) return cache.families;
  const client = await clerkClient();
  const families: Family[] = [];
  for (let offset = 0; offset < 10_000; offset += 500) {
    const { data } = await client.users.getUserList({ limit: 500, offset });
    for (const u of data) {
      const f = toFamily(u);
      if (f) families.push(f);
    }
    if (data.length < 500) break;
  }
  cache = { at: Date.now(), families };
  return families;
}

function rank(entries: BoardEntry[]): BoardEntry[] {
  return entries
    .filter((e) => e.score > 0)
    .sort((a, b) => b.score - a.score || a.nickname.localeCompare(b.nickname));
}

/** Weekly Word Race — members' children only. */
export async function weeklyBoard(week = currentWeekKey(), fresh = false): Promise<BoardEntry[]> {
  const families = await loadFamilies(fresh);
  return rank(
    families
      .filter((f) => f.member)
      .flatMap((f) =>
        f.children.map((c) => ({
          userId: f.userId,
          childId: c.id,
          nickname: c.nickname,
          avatar: c.avatar,
          score: wordsInWeek(f.progress[c.id] ?? defaultChildProgress, week),
        })),
      ),
  );
}

/** Monthly Park Hunt — every family. */
export async function monthlyParkHuntBoard(month = monthKeyOf()): Promise<BoardEntry[]> {
  const families = await loadFamilies();
  return rank(
    families.flatMap((f) =>
      f.children.map((c) => {
        const p = f.progress[c.id];
        return {
          userId: f.userId,
          childId: c.id,
          nickname: c.nickname,
          avatar: c.avatar,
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
 * Award the top 3 of `week` (default: last week). Safe to call repeatedly —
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
      feathers: WEEKLY_PRIZES[i],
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
