// What the daily reminder says. Every line is something TRUE about the child
// right now (an egg nearly hatched, a place in the race, a gift not opened) —
// never made-up urgency. Pure: no server or browser APIs, so it is easy to test.

import { WORDS_TO_HATCH, type ChildProgress } from "./child-profile";
import { levelProgress } from "./explorer-level";

export interface ReminderFacts {
  nickname: string;
  progress: ChildProgress;
  /** YYYY-MM on the family's device, to read the monthly word counter. */
  month: string;
  /** Members only: place in this week's Word Race (1 = first). */
  race?: { place: number; toMoveUp: number; daysLeft: number };
  /** Letter Pop Challenge (members): results not looked at yet / boards waiting for a taker. */
  newResults?: number;
  openChallenges?: number;
  /** Kinds used on the last few days, oldest first. Avoided so days don't repeat. */
  recent?: string[];
}

export interface Reminder {
  kind: string;
  title: string;
  body: string;
  /** Page the reminder opens. */
  url: string;
}

const GOLDEN_FEATHER_GOAL = 1000;

const words = (n: number) => `${n} more word${n === 1 ? "" : "s"}`;
const days = (n: number) => (n <= 1 ? "Last day" : `${n} days left`);

/** Every reminder that is true for this child today, most exciting first. */
export function reminderOptions(f: ReminderFacts): Reminder[] {
  const p = f.progress;
  const name = f.nickname.trim().slice(0, 20) || "Your explorer";
  const out: Reminder[] = [];

  if ((p.leaderboardWins ?? []).some((w) => !w.seen)) {
    out.push({
      kind: "win",
      title: `${name} won a Word Race prize! 🏆`,
      body: "Open Ms. Feather Pop to see the feathers they won.",
      url: "/",
    });
  }

  if ((f.newResults ?? 0) > 0) {
    out.push({
      kind: "duel-result",
      title: `${name}'s challenge has a result 🆚`,
      body: "Another player took the same Letter Pop board. Tap to see who won.",
      url: "/play/challenge",
    });
  }

  if (p.egg) {
    const total = p.egg.wordsToHatch ?? WORDS_TO_HATCH;
    const left = total - ((p.wordsFound ?? 0) - p.egg.wordsAtStart);
    if (left > 0 && left <= 10) {
      out.push({
        kind: "egg",
        title: `${name}'s egg is about to hatch 🥚`,
        body: `Only ${words(left)} to see who is inside.`,
        url: "/sort",
      });
    }
  }

  const level = levelProgress(p.wordsFound ?? 0);
  const toLevel = level.need - level.into;
  if ((p.wordsFound ?? 0) > 0 && toLevel <= 5) {
    out.push({
      kind: "level",
      title: `${name} is nearly Level ${level.level + 1} ⭐`,
      body: `Just ${words(toLevel)} to level up.`,
      url: "/sort",
    });
  }

  if (f.race) {
    const { place, toMoveUp, daysLeft } = f.race;
    out.push(
      place === 1
        ? {
            kind: "race",
            title: `${name} is 1st in the Word Race 🏆`,
            body: `${days(daysLeft)} this week. Can they stay on top?`,
            url: "/leaderboard",
          }
        : {
            kind: "race",
            title: `${name} is #${place} in the Word Race`,
            body: `${words(toMoveUp)} to move up a place. ${days(daysLeft)} this week.`,
            url: "/leaderboard",
          },
    );
  }

  if ((f.openChallenges ?? 0) > 0) {
    out.push({
      kind: "duel-open",
      title: "A Letter Pop challenge is waiting 🆚",
      body: `Same letters, two minutes each. Can ${name} win it?`,
      url: "/play/challenge",
    });
  }

  const monthWords = p.monthKey === f.month ? p.wordsThisMonth ?? 0 : 0;
  if (
    monthWords >= 600 &&
    monthWords < GOLDEN_FEATHER_GOAL &&
    !(p.goldenFeatherMonths ?? []).includes(f.month)
  ) {
    out.push({
      kind: "golden",
      title: `${name} is chasing the Golden Feather ✨`,
      body: `${monthWords} of 1,000 words this month. ${words(GOLDEN_FEATHER_GOAL - monthWords)} to go.`,
      url: "/sort",
    });
  }

  if ((p.freeSpins ?? 0) > 0) {
    out.push({
      kind: "spin",
      title: `${name} has a free spin 🎡`,
      body: "Spin the wheel and see where it lands.",
      url: "/spin",
    });
  }

  // Always true: the gift is new every day (and no reminder goes out on a day
  // the app was already opened).
  out.push({
    kind: "gift",
    title: `${name}'s Daily Gift is ready 🎁`,
    body: "Tap to open today's surprise.",
    url: "/",
  });

  if ((p.letterPopBest ?? 0) > 0) {
    out.push({
      kind: "record",
      title: `Can ${name} beat ${p.letterPopBest}? 🔤`,
      body: "That is their Letter Pop record. Today could be the day.",
      url: "/play",
    });
  }

  out.push({
    kind: "word",
    title: "A new magic word is hiding 🪶",
    body: `The birds need ${name} to sort their feathers and find it.`,
    url: "/sort",
  });

  return out;
}

/**
 * Today's reminder: the most exciting true thing that was not used in the
 * last few days. If everything was used recently, the one used longest ago.
 */
export function pickReminder(f: ReminderFacts): Reminder {
  const options = reminderOptions(f);
  const recent = f.recent ?? [];
  const fresh = options.find((o) => !recent.includes(o.kind));
  if (fresh) return fresh;
  return options.reduce((best, o) => (recent.indexOf(o.kind) < recent.indexOf(best.kind) ? o : best));
}

/** How many past kinds to remember (so the next few days pick something else). */
export const RECENT_KINDS = 3;

export function rememberKind(recent: string[] | undefined, kind: string): string[] {
  return [...(recent ?? []).filter((k) => k !== kind), kind].slice(-RECENT_KINDS);
}
