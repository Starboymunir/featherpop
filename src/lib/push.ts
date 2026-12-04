// Daily reminders — storage + sending (Web Push, no database).
//
// A parent turns reminders on per device. The browser hands us a push
// subscription for that device, which we keep on the parent's own account in
// privateMetadata.push[<id>]. Clerk caps private metadata at 8 KB for the
// whole account (child progress lives there too), so the record uses short
// keys and an account keeps at most MAX_DEVICES devices.
//
// Needs two env vars: NEXT_PUBLIC_VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY
// (make a pair with `npx web-push generate-vapid-keys`). Without them the
// feature is switched off everywhere and nothing is shown.

import "server-only";
import { createHash } from "node:crypto";
import { clerkClient } from "@clerk/nextjs/server";
import webpush from "web-push";
import { DEFAULT_REMINDER_HOUR, isReminderHour } from "@/lib/reminder-times";

export const MAX_DEVICES = 2;
const FALLBACK_ZONE = "America/New_York";

export interface PushDevice {
  /** Push endpoint + the two keys the browser gave us. */
  e: string;
  p: string;
  a: string;
  /** IANA time zone of the device, and the local hour to send at. */
  z: string;
  h: number;
  /** When reminders were turned on (ms). */
  t: number;
  /** The explorer last active on this device — who the reminder is about. */
  c?: string;
  /** Seen inside the Android app: links open the app view (no prices). */
  app?: 1;
  /** Local YYYY-MM-DD the app was last opened on this device. */
  seen?: string;
  /** Local YYYY-MM-DD of the last reminder, and the last few kinds sent. */
  sent?: string;
  k?: string;
}

export function pushReady(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

/** Short stable id for a device (its endpoint is long and changes rarely). */
export function deviceId(endpoint: string): string {
  return createHash("sha256").update(endpoint).digest("hex").slice(0, 12);
}

// Only the real browser push services — the endpoint comes from the client,
// and the server posts to it.
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^android\.googleapis\.com$/,
  /(^|\.)push\.apple\.com$/,
  /(^|\.)push\.services\.mozilla\.com$/,
  /(^|\.)notify\.windows\.com$/,
];

export function validEndpoint(endpoint: string): boolean {
  if (typeof endpoint !== "string" || endpoint.length > 600) return false;
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && PUSH_HOSTS.some((h) => h.test(u.hostname));
  } catch {
    return false;
  }
}

const B64URL = /^[A-Za-z0-9_-]+$/;
export function validKeys(p256dh: string, auth: string): boolean {
  return (
    typeof p256dh === "string" && p256dh.length >= 80 && p256dh.length <= 100 && B64URL.test(p256dh) &&
    typeof auth === "string" && auth.length >= 16 && auth.length <= 40 && B64URL.test(auth)
  );
}

export function safeZone(zone: unknown): string {
  if (typeof zone === "string" && zone.length <= 40) {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: zone });
      return zone;
    } catch {
      /* unknown zone */
    }
  }
  return FALLBACK_ZONE;
}

export interface LocalNow {
  /** YYYY-MM-DD */
  date: string;
  /** 0–23 */
  hour: number;
  /** 0 = Sunday … 6 = Saturday */
  weekday: number;
}

/** The date and hour it is right now on a device in `zone`. */
export function localNow(zone: string, now: Date = new Date()): LocalNow {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: safeZone(zone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    hour: Number(get("hour")) % 24,
    weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday").slice(0, 3)),
  };
}

/** Whole days from one YYYY-MM-DD to another. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

/** Parse privateMetadata.push, dropping anything malformed. */
export function readPush(raw: unknown): Record<string, PushDevice> {
  const out: Record<string, PushDevice> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!v || typeof v !== "object") continue;
    const d = v as Partial<PushDevice>;
    if (typeof d.e !== "string" || typeof d.p !== "string" || typeof d.a !== "string") continue;
    out[id] = {
      e: d.e,
      p: d.p,
      a: d.a,
      z: safeZone(d.z),
      h: isReminderHour(d.h) ? d.h : DEFAULT_REMINDER_HOUR,
      t: typeof d.t === "number" ? d.t : 0,
      c: typeof d.c === "string" ? d.c : undefined,
      app: d.app === 1 ? 1 : undefined,
      seen: typeof d.seen === "string" ? d.seen : undefined,
      sent: typeof d.sent === "string" ? d.sent : undefined,
      k: typeof d.k === "string" ? d.k : undefined,
    };
  }
  return out;
}

/**
 * Change some devices on an account. A partial update: Clerk deep-merges
 * metadata, so only the keys named here change and `null` removes a device.
 */
export async function savePush(userId: string, patch: Record<string, Partial<PushDevice> | null>): Promise<void> {
  const client = await clerkClient();
  await client.users.updateUserMetadata(userId, { privateMetadata: { push: patch } });
}

export interface PushMessage {
  title: string;
  body: string;
  url: string;
}

/** "gone" = the browser dropped this subscription; forget the device. */
export async function sendPush(d: PushDevice, msg: PushMessage): Promise<"ok" | "gone" | "failed"> {
  if (!pushReady() || !validEndpoint(d.e)) return "failed";
  try {
    await webpush.sendNotification(
      { endpoint: d.e, keys: { p256dh: d.p, auth: d.a } },
      JSON.stringify(msg),
      {
        vapidDetails: {
          subject: process.env.VAPID_SUBJECT || "https://play.msfeatherpop.com",
          publicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
          privateKey: process.env.VAPID_PRIVATE_KEY!,
        },
        // A phone that is off for the evening should not get this at midnight.
        TTL: 4 * 60 * 60,
      },
    );
    return "ok";
  } catch (err) {
    const status = (err as { statusCode?: number })?.statusCode;
    if (status === 404 || status === 410) return "gone";
    console.warn("[push] send failed", status ?? err);
    return "failed";
  }
}
