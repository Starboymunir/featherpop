// Browser side of the daily reminder: asks the phone for permission, gets a
// push subscription from the browser and hands it to the server. Client only.

import {
  getReminderHourAction,
  removePushDeviceAction,
  savePushDeviceAction,
  touchPushDeviceAction,
} from "@/lib/push-actions";
import { isAndroidAppNow } from "@/lib/use-android-app";

/** Empty until the VAPID keys are set — then the whole feature stays hidden. */
export const PUSH_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

// Remembered on the device: which subscription is on, the last day we told
// the server the app was opened, and when the Home prompt was dismissed.
const LS_ENDPOINT = "fp_push_endpoint";
const LS_DAY = "fp_push_day";
const LS_SNOOZE = "fp_push_snooze";
const SNOOZE_MS = 14 * 86_400_000;

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* storage blocked */
  }
}

export type PushSupport = "ok" | "ios-install" | "unsupported";

/**
 * "ios-install": iPhone/iPad Safari only allows reminders once the site has
 * been added to the Home Screen and opened from there.
 */
export function pushSupport(): PushSupport {
  if (!PUSH_KEY || typeof window === "undefined") return "unsupported";
  if ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window) return "ok";
  const ios =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return ios ? "ios-install" : "unsupported";
}

export function permissionBlocked(): boolean {
  return typeof Notification !== "undefined" && Notification.permission === "denied";
}

function deviceZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch {
    return "";
  }
}

function localDay(): string {
  const d = new Date();
  return `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, "0")}-${`${d.getDate()}`.padStart(2, "0")}`;
}

function keyBytes(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** The subscription this browser has for the site, if reminders are on here. */
export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== "ok") return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration("/");
    return reg ? await reg.pushManager.getSubscription() : null;
  } catch {
    return null;
  }
}

async function subscribe(): Promise<PushSubscription> {
  const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  await navigator.serviceWorker.ready;
  const options = { userVisibleOnly: true, applicationServerKey: keyBytes(PUSH_KEY) };
  const existing = await reg.pushManager.getSubscription();
  if (existing) return existing;
  return reg.pushManager.subscribe(options);
}

export type TurnOnResult =
  | { ok: true; endpoint: string }
  | { ok: false; reason: "unsupported" | "blocked" | "failed"; detail?: string };

/** Ask for permission (if not given yet) and switch reminders on for this device. */
export async function turnOnReminders(hour?: number): Promise<TurnOnResult> {
  if (pushSupport() !== "ok") return { ok: false, reason: "unsupported" };
  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return { ok: false, reason: "blocked" };
    const sub = await subscribe();
    const keys = sub.toJSON().keys ?? {};
    const res = await savePushDeviceAction({
      endpoint: sub.endpoint,
      p256dh: keys.p256dh ?? "",
      auth: keys.auth ?? "",
      zone: deviceZone(),
      hour,
      app: isAndroidAppNow(),
    });
    if (!res.ok) {
      await sub.unsubscribe().catch(() => {});
      return { ok: false, reason: "failed", detail: res.reason };
    }
    write(LS_ENDPOINT, sub.endpoint);
    write(LS_DAY, localDay());
    return { ok: true, endpoint: sub.endpoint };
  } catch {
    return { ok: false, reason: "failed" };
  }
}

export async function turnOffReminders(): Promise<void> {
  const sub = await currentSubscription();
  const endpoint = sub?.endpoint ?? read(LS_ENDPOINT);
  write(LS_ENDPOINT, null);
  write(LS_DAY, null);
  await sub?.unsubscribe().catch(() => {});
  if (endpoint) await removePushDeviceAction(endpoint);
}

/**
 * Runs when the app opens, signed in. On a device with reminders on, once a
 * day it tells the server the family showed up (so today needs no reminder),
 * and repairs the subscription if the browser replaced or dropped it.
 */
export async function pushHeartbeat(): Promise<void> {
  if (pushSupport() !== "ok") return;
  const known = read(LS_ENDPOINT);
  if (!known) return; // reminders are off on this device

  if (Notification.permission !== "granted") {
    // The parent switched notifications off in the phone's settings.
    write(LS_ENDPOINT, null);
    await removePushDeviceAction(known);
    return;
  }

  const sub = await currentSubscription();
  if (!sub || sub.endpoint !== known) {
    // The browser gave this device a new subscription: move to it, keeping
    // the time the parent chose.
    const hour = await getReminderHourAction(known).catch(() => null);
    await removePushDeviceAction(known);
    const again = await turnOnReminders(hour ?? undefined);
    if (!again.ok) write(LS_ENDPOINT, null);
    return;
  }

  if (read(LS_DAY) === localDay()) return;
  const res = await touchPushDeviceAction({ endpoint: known, zone: deviceZone(), app: isAndroidAppNow() });
  if (res === "ok") {
    write(LS_DAY, localDay());
  } else if (res === "unknown") {
    // This account no longer has the device (reminders were turned on on
    // other devices, or someone else signed in here).
    write(LS_ENDPOINT, null);
    await sub.unsubscribe().catch(() => {});
  }
  // "retry": leave everything as it is and try again next time the app opens.
}

/** Should Home offer reminders? Not if they are on, blocked, or recently dismissed. */
export async function shouldOfferReminders(): Promise<boolean> {
  if (pushSupport() !== "ok" || permissionBlocked()) return false;
  if (Date.now() - Number(read(LS_SNOOZE) ?? 0) < SNOOZE_MS) return false;
  return (await currentSubscription()) === null;
}

export function snoozeReminderOffer(): void {
  write(LS_SNOOZE, String(Date.now()));
}
