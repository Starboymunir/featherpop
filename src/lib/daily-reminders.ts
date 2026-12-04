// The daily reminder run. Called every hour by Vercel Cron
// (/api/cron/daily-reminders). For each device with reminders on it checks
// the time ON THAT DEVICE and sends at most one reminder a day:
//   - at the hour the parent chose (with a 2-hour catch-up window),
//   - not on a day the app was already opened or the child already played,
//   - once a week (Saturdays) after 7 quiet days, and not at all after 30.

import "server-only";
import { defaultChildProgress } from "@/lib/child-profile";
import {
  currentWeekKey,
  daysLeftInWeek,
  loadAllFamilies,
  weeklyBoard,
  type BoardEntry,
  type Family,
} from "@/lib/leaderboard";
import { buildLobby, readDuels } from "@/lib/letter-pop-duel";
import {
  daysBetween,
  localNow,
  pushReady,
  readPush,
  savePush,
  sendPush,
  type LocalNow,
  type PushDevice,
} from "@/lib/push";
import { pickReminder, rememberKind, type Reminder } from "@/lib/reminder-hooks";

const CATCH_UP_HOURS = 2;
const WEEKLY_AFTER_DAYS = 7;
const STOP_AFTER_DAYS = 30;
const SATURDAY = 6;
/** Only the first ten places of the race are worth a reminder. */
const RACE_PLACES = 10;

/** The explorer a device's reminders are about. */
function childFor(family: Family, d: PushDevice) {
  return family.children.find((c) => c.id === d.c) ?? family.children[0] ?? null;
}

/** Is a reminder due on this device right now? */
export function isDue(d: PushDevice, local: LocalNow, lastPlayedAt?: number): boolean {
  if (d.sent === local.date || d.seen === local.date) return false;
  if (local.hour < d.h || local.hour > d.h + CATCH_UP_HOURS) return false;
  const played = lastPlayedAt ? localNow(d.z, new Date(lastPlayedAt)).date : "";
  if (played === local.date) return false;
  // Days since the family last showed up (opened the app here, or played anywhere).
  const lastActive = [d.seen, played, d.t ? localNow(d.z, new Date(d.t)).date : ""]
    .filter(Boolean)
    .sort()
    .pop();
  const quiet = lastActive ? daysBetween(lastActive, local.date) : 0;
  if (quiet > STOP_AFTER_DAYS) return false;
  if (quiet > WEEKLY_AFTER_DAYS && local.weekday !== SATURDAY) return false;
  return true;
}

/** What to say on this device today. */
export function buildReminder(
  all: Family[],
  board: BoardEntry[],
  family: Family,
  d: PushDevice,
  now: Date = new Date(),
): Reminder | null {
  const child = childFor(family, d);
  if (!child) return null;
  const progress = { ...defaultChildProgress, ...family.progress[child.id] };

  // Race places and challenges are member features (free families don't see ranks).
  let race: { place: number; toMoveUp: number; daysLeft: number } | undefined;
  let newResults = 0;
  let openChallenges = 0;
  if (family.member) {
    const i = board.findIndex((e) => e.userId === family.userId && e.childId === child.id);
    if (i >= 0 && i < RACE_PLACES) {
      race = {
        place: i + 1,
        toMoveUp: i > 0 ? board[i - 1].score - board[i].score + 1 : 0,
        daysLeft: daysLeftInWeek(currentWeekKey(), now),
      };
    }
    const lobby = buildLobby(all, { userId: family.userId, childId: child.id, store: readDuels(family.duels) }, now.getTime());
    newResults = lobby.newResults;
    openChallenges = lobby.open.length;
  }

  const r = pickReminder({
    nickname: child.nickname,
    progress,
    month: localNow(d.z, now).date.slice(0, 7),
    race,
    newResults,
    openChallenges,
    recent: d.k ? d.k.split(",") : [],
  });
  // In the Android app the link must open the app view (no prices).
  return d.app ? { ...r, url: `${r.url}${r.url.includes("?") ? "&" : "?"}twa=1` } : r;
}

export interface ReminderRun {
  ok: boolean;
  reason?: string;
  /** Devices with reminders on / due this hour / sent / removed (dead) / failed. */
  devices: number;
  due: number;
  sent: number;
  gone: number;
  failed: number;
}

export async function runDailyReminders(now: Date = new Date()): Promise<ReminderRun> {
  const run: ReminderRun = { ok: true, devices: 0, due: 0, sent: 0, gone: 0, failed: 0 };
  if (!pushReady()) return { ...run, ok: false, reason: "Push keys are not configured." };

  const all = await loadAllFamilies(true);
  const withDevices = all
    .map((f) => ({ f, map: readPush(f.push) }))
    .filter((x) => Object.keys(x.map).length > 0);
  run.devices = withDevices.reduce((n, x) => n + Object.keys(x.map).length, 0);
  if (!run.devices) return run;
  const board = await weeklyBoard();

  // A few families at a time keeps the run short without flooding anyone.
  for (let i = 0; i < withDevices.length; i += 10) {
    await Promise.all(
      withDevices.slice(i, i + 10).map(async ({ f, map }) => {
        const patch: Record<string, Partial<PushDevice> | null> = {};
        for (const [id, d] of Object.entries(map)) {
          const local = localNow(d.z, now);
          const child = childFor(f, d);
          if (!child || !isDue(d, local, f.progress[child.id]?.lastPlayedAt)) continue;
          run.due++;
          const r = buildReminder(all, board, f, d, now);
          if (!r) continue;
          const res = await sendPush(d, { title: r.title, body: r.body, url: r.url });
          if (res === "ok") {
            run.sent++;
            patch[id] = { sent: local.date, k: rememberKind(d.k ? d.k.split(",") : [], r.kind).join(",") };
          } else if (res === "gone") {
            run.gone++;
            patch[id] = null;
          } else {
            run.failed++;
          }
        }
        if (Object.keys(patch).length) {
          // The "sent today" mark is what stops a second reminder in the
          // catch-up hours, so try twice before giving up.
          await savePush(f.userId, patch)
            .catch(() => new Promise((r) => setTimeout(r, 1500)).then(() => savePush(f.userId, patch)))
            .catch((err) => console.warn("[push] could not save run", f.userId, err));
        }
      }),
    );
  }
  return run;
}
