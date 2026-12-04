"use server";

// Server actions for the daily reminder — see push.ts for how devices are
// stored. Every write goes to the caller's OWN account as a partial update.

import { auth, clerkClient } from "@clerk/nextjs/server";
import { getActiveChildId } from "@/lib/active-child-server";
import { buildReminder } from "@/lib/daily-reminders";
import { loadAllFamilies, weeklyBoard } from "@/lib/leaderboard";
import {
  MAX_DEVICES,
  deviceId,
  localNow,
  pushReady,
  readPush,
  safeZone,
  savePush,
  sendPush,
  validEndpoint,
  validKeys,
  type PushDevice,
} from "@/lib/push";
import { DEFAULT_REMINDER_HOUR, isReminderHour } from "@/lib/reminder-times";

export type PushResult = { ok: true } | { ok: false; reason: string };

const TRY_AGAIN = "Could not save that. Please try again.";

async function myDevices(): Promise<{ userId: string; map: Record<string, PushDevice> } | null> {
  const { userId } = await auth();
  if (!userId) return null;
  const client = await clerkClient();
  const user = await client.users.getUser(userId);
  return { userId, map: readPush(user.privateMetadata?.push) };
}

/** Turn reminders on for this device (or refresh its details). */
export async function savePushDeviceAction(input: {
  endpoint: string;
  p256dh: string;
  auth: string;
  zone: string;
  hour?: number;
  app?: boolean;
}): Promise<PushResult> {
  if (!pushReady()) return { ok: false, reason: "Reminders are not set up yet." };
  if (!validEndpoint(input.endpoint) || !validKeys(input.p256dh, input.auth)) {
    return { ok: false, reason: "This browser's reminder details were not recognised." };
  }
  const me = await myDevices();
  if (!me) return { ok: false, reason: "Please sign in first." };

  const id = deviceId(input.endpoint);
  const old = me.map[id];
  const zone = safeZone(input.zone);
  const device: PushDevice = {
    e: input.endpoint,
    p: input.p256dh,
    a: input.auth,
    z: zone,
    h: isReminderHour(input.hour) ? input.hour : old?.h ?? DEFAULT_REMINDER_HOUR,
    t: old?.t || Date.now(),
    // They are in the app right now, so today needs no reminder.
    seen: localNow(zone).date,
  };
  const child = await getActiveChildId();
  if (child) device.c = child;
  if (input.app || old?.app) device.app = 1;

  // Keep the account small: the device used longest ago makes room.
  const patch: Record<string, Partial<PushDevice> | null> = { [id]: device };
  const others = Object.entries(me.map)
    .filter(([k]) => k !== id)
    .sort((a, b) => (b[1].seen ?? "").localeCompare(a[1].seen ?? "") || b[1].t - a[1].t);
  for (const [k] of others.slice(MAX_DEVICES - 1)) patch[k] = null;

  try {
    await savePush(me.userId, patch);
    return { ok: true };
  } catch (err) {
    console.warn("[push] save failed", err);
    return { ok: false, reason: TRY_AGAIN };
  }
}

/** Turn reminders off for this device. */
export async function removePushDeviceAction(endpoint: string): Promise<void> {
  const { userId } = await auth();
  if (!userId || typeof endpoint !== "string") return;
  await savePush(userId, { [deviceId(endpoint)]: null }).catch(() => {});
}

/**
 * Once a day when the app opens on a device with reminders on: note that the
 * family showed up (so today needs no reminder) and who is playing.
 *  - "unknown": this account no longer has the device — the caller switches
 *    reminders off locally.
 *  - "retry": nobody is signed in, or the account could not be read. Nothing
 *    is known about the device, so the caller must leave it alone.
 */
export async function touchPushDeviceAction(input: {
  endpoint: string;
  zone: string;
  app?: boolean;
}): Promise<"ok" | "unknown" | "retry"> {
  const me = await myDevices().catch(() => null);
  if (!me || typeof input.endpoint !== "string") return "retry";
  const id = deviceId(input.endpoint);
  if (!me.map[id]) return "unknown";
  const zone = safeZone(input.zone);
  const patch: Partial<PushDevice> = { z: zone, seen: localNow(zone).date };
  const child = await getActiveChildId();
  if (child) patch.c = child;
  if (input.app) patch.app = 1;
  try {
    await savePush(me.userId, { [id]: patch });
    return "ok";
  } catch {
    return "retry";
  }
}

/** The reminder time chosen for this device, or null if reminders are off here. */
export async function getReminderHourAction(endpoint: string): Promise<number | null> {
  const me = await myDevices().catch(() => null);
  if (!me || typeof endpoint !== "string") return null;
  return me.map[deviceId(endpoint)]?.h ?? null;
}

export async function setReminderHourAction(endpoint: string, hour: number): Promise<PushResult> {
  if (!isReminderHour(hour)) return { ok: false, reason: "Pick one of the times shown." };
  const me = await myDevices();
  if (!me) return { ok: false, reason: "Please sign in first." };
  const id = deviceId(endpoint);
  if (!me.map[id]) return { ok: false, reason: "Reminders are off on this device." };
  try {
    await savePush(me.userId, { [id]: { h: hour } });
    return { ok: true };
  } catch {
    return { ok: false, reason: TRY_AGAIN };
  }
}

/** Send this device the reminder it would get today, right now. */
export async function sendSampleReminderAction(endpoint: string): Promise<PushResult> {
  if (!pushReady()) return { ok: false, reason: "Reminders are not set up yet." };
  const me = await myDevices();
  if (!me) return { ok: false, reason: "Please sign in first." };
  const d = me.map[deviceId(endpoint)];
  if (!d) return { ok: false, reason: "Reminders are off on this device." };

  const all = await loadAllFamilies();
  const family = all.find((f) => f.userId === me.userId);
  if (!family) return { ok: false, reason: "Add an explorer first." };
  // Use the explorer who is playing on this device right now.
  const child = (await getActiveChildId()) ?? d.c;
  const r = buildReminder(all, await weeklyBoard(), family, { ...d, c: child }, new Date());
  if (!r) return { ok: false, reason: "Add an explorer first." };

  const res = await sendPush(d, { title: r.title, body: r.body, url: r.url });
  if (res === "ok") return { ok: true };
  if (res === "gone") {
    await savePush(me.userId, { [deviceId(endpoint)]: null }).catch(() => {});
    return { ok: false, reason: "This device stopped accepting reminders. Turn them on again." };
  }
  return { ok: false, reason: "The reminder could not be sent. Please try again." };
}
