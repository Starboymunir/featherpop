// Letter Pop Challenge — one member plays a board, another member plays the
// very same board, the higher score wins. Not live: each plays when they like.
//
// No DB. Each account only ever writes its OWN Clerk metadata
// (privateMetadata.letterPopDuels), so two players can never overwrite each
// other:
//   hosted[key]  a board I played and left waiting for a challenger
//   joined[key]  someone else's board I took on (key = the host's key)
// Who took whose board is worked out by scanning every family (the same
// cached scan the leaderboards use). Only nicknames + avatars are shown, and
// there is no chat or any other contact between players.

import "server-only";
import { currentUser } from "@clerk/nextjs/server";
import { getActiveChildId } from "@/lib/active-child-server";
import type { ChildProfile } from "@/lib/child-profile";
import type { Family } from "@/lib/leaderboard";
import { isMemberActive, type Membership } from "@/lib/membership";
import { isOwnerUser } from "@/lib/owner";

/** A board waits this long for a challenger. */
export const DUEL_OPEN_MS = 7 * 86_400_000;
/** A challenger who starts a board has this long to finish before it reopens. */
const PLAYING_MS = 15 * 60_000;
/** Boards one explorer can have waiting at the same time. */
export const MAX_WAITING = 2;
/** Records kept per account, per list (Clerk metadata is small). */
export const KEEP_DUELS = 6;

/** A board I set. `c` child, `g` 16 letters, `s` score, `w` words, `t` when. */
export interface HostedDuel {
  c: string;
  g: string;
  s: number;
  w: number;
  t: number;
}
/**
 * A board I took on. `h` host account, `c` my child, `t` when I started,
 * `s`/`w`/`d` my score, words and finish time (absent until I finish), and a
 * snapshot of the host (`hn` nickname, `ha` avatar, `hs` score).
 */
export interface JoinedDuel {
  h: string;
  c: string;
  t: number;
  s?: number;
  w?: number;
  d?: number;
  hn: string;
  ha?: string;
  hs: number;
}
export interface DuelStore {
  hosted: Record<string, HostedDuel>;
  joined: Record<string, JoinedDuel>;
  /** Results up to this time have been seen in the lobby. */
  seen: number;
}

export interface DuelPlayer {
  nickname: string;
  avatar?: string;
}
export interface OpenChallenge {
  host: string;
  key: string;
  player: DuelPlayer;
  at: number;
}
export type MyChallenge =
  | { id: string; kind: "waiting"; at: number; myScore: number; playing: boolean }
  | {
      id: string;
      kind: "result";
      at: number;
      myScore: number;
      theirScore: number;
      opponent: DuelPlayer;
      /** A challenger finished my board and I have not seen it yet. */
      isNew: boolean;
    };
export interface ChallengeLobbyData {
  open: OpenChallenge[];
  mine: MyChallenge[];
  /** Boards of mine still waiting (or being played right now). */
  waitingCount: number;
  newResults: number;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

export function readDuels(raw: unknown): DuelStore {
  const out: DuelStore = { hosted: {}, joined: {}, seen: 0 };
  if (!isObj(raw)) return out;
  if (isObj(raw.hosted)) {
    for (const [k, v] of Object.entries(raw.hosted)) {
      if (isObj(v) && typeof v.c === "string" && typeof v.g === "string" && typeof v.s === "number" && typeof v.t === "number") {
        out.hosted[k] = { c: v.c, g: v.g, s: v.s, w: typeof v.w === "number" ? v.w : 0, t: v.t };
      }
    }
  }
  if (isObj(raw.joined)) {
    for (const [k, v] of Object.entries(raw.joined)) {
      if (isObj(v) && typeof v.h === "string" && typeof v.c === "string" && typeof v.t === "number") {
        out.joined[k] = {
          h: v.h,
          c: v.c,
          t: v.t,
          s: typeof v.s === "number" ? v.s : undefined,
          w: typeof v.w === "number" ? v.w : undefined,
          d: typeof v.d === "number" ? v.d : undefined,
          hn: typeof v.hn === "string" ? v.hn : "Explorer",
          ha: typeof v.ha === "string" ? v.ha : undefined,
          hs: typeof v.hs === "number" ? v.hs : 0,
        };
      }
    }
  }
  if (typeof raw.seen === "number") out.seen = raw.seen;
  return out;
}

function playerOf(f: Family, childId: string): DuelPlayer {
  const c = f.children.find((x) => x.id === childId);
  return { nickname: c?.nickname ?? "Explorer", avatar: c?.avatar };
}

/**
 * Everything the lobby shows for one explorer. `me.store` is read fresh from
 * the signed-in account; other families come from the (briefly cached) scan.
 */
export function buildLobby(
  all: Family[],
  me: { userId: string; childId: string; store: DuelStore },
  now: number = Date.now(),
): ChallengeLobbyData {
  const storeOf = (f: Family) => (f.userId === me.userId ? me.store : readDuels(f.duels));

  // Who has taken on which board: "<host account>:<key>" -> attempts.
  const attempts = new Map<string, { userId: string; j: JoinedDuel; player: DuelPlayer }[]>();
  const seenMe = all.some((f) => f.userId === me.userId);
  const everyone = seenMe ? all : [...all, { userId: me.userId, owner: false, member: true, children: [], progress: {}, duels: null, push: null } as Family];
  for (const f of everyone) {
    for (const [key, j] of Object.entries(storeOf(f).joined)) {
      const id = `${j.h}:${key}`;
      const list = attempts.get(id) ?? [];
      list.push({ userId: f.userId, j, player: playerOf(f, j.c) });
      attempts.set(id, list);
    }
  }
  const stateOf = (host: string, key: string) => {
    const list = attempts.get(`${host}:${key}`) ?? [];
    const done = list.filter((a) => a.j.d != null).sort((a, b) => (a.j.d ?? 0) - (b.j.d ?? 0))[0];
    return {
      done,
      playing: !done && list.some((a) => now - a.j.t < PLAYING_MS),
      triedByMe: list.some((a) => a.userId === me.userId),
    };
  };

  const open: OpenChallenge[] = [];
  for (const f of all) {
    if (f.userId === me.userId || !f.member) continue;
    for (const [key, d] of Object.entries(readDuels(f.duels).hosted)) {
      if (now - d.t > DUEL_OPEN_MS) continue;
      const st = stateOf(f.userId, key);
      if (st.done || st.playing || st.triedByMe) continue;
      open.push({ host: f.userId, key, player: playerOf(f, d.c), at: d.t });
    }
  }
  open.sort((a, b) => a.at - b.at); // the one waiting longest goes first

  const mine: MyChallenge[] = [];
  let waitingCount = 0;
  for (const [key, d] of Object.entries(me.store.hosted)) {
    if (d.c !== me.childId) continue;
    const st = stateOf(me.userId, key);
    if (st.done) {
      mine.push({
        id: `h-${key}`,
        kind: "result",
        at: st.done.j.d ?? d.t,
        myScore: d.s,
        theirScore: st.done.j.s ?? 0,
        opponent: st.done.player,
        isNew: (st.done.j.d ?? 0) > me.store.seen,
      });
    } else if (now - d.t <= DUEL_OPEN_MS) {
      waitingCount++;
      mine.push({ id: `h-${key}`, kind: "waiting", at: d.t, myScore: d.s, playing: st.playing });
    }
  }
  for (const [key, j] of Object.entries(me.store.joined)) {
    if (j.c !== me.childId || j.d == null) continue;
    mine.push({
      id: `j-${key}`,
      kind: "result",
      at: j.d,
      myScore: j.s ?? 0,
      theirScore: j.hs,
      opponent: { nickname: j.hn, avatar: j.ha },
      isNew: false,
    });
  }
  mine.sort((a, b) => b.at - a.at);

  return { open: open.slice(0, 12), mine, waitingCount, newResults: mine.filter((m) => m.kind === "result" && m.isNew).length };
}

export interface DuelViewer {
  userId: string;
  /** The explorer who is playing right now (null: none picked yet). */
  child: ChildProfile | null;
  /** Challenges are for members (the owner counts as one). */
  member: boolean;
  store: DuelStore;
}

/** The signed-in account, its active explorer and its own challenge records (read fresh). */
export async function getDuelViewer(): Promise<DuelViewer | null> {
  const user = await currentUser();
  if (!user) return null;
  const children = (Array.isArray(user.publicMetadata?.children) ? user.publicMetadata.children : []) as ChildProfile[];
  const activeId = await getActiveChildId();
  const child = children.find((c) => c.id === activeId) ?? (children.length === 1 ? children[0] : null);
  const m = (user.publicMetadata?.membership ?? { status: "none" }) as Membership;
  return {
    userId: user.id,
    child,
    member: isOwnerUser(user) || isMemberActive({ ...m, status: m.status ?? "none" }),
    store: readDuels(user.privateMetadata?.letterPopDuels),
  };
}
