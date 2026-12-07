"use client";

// Account → Daily reminder. The parent turns the reminder on or off for THIS
// device, picks the time, and can send a sample to see what it looks like.

import { useEffect, useState, useSyncExternalStore } from "react";
import { Send } from "lucide-react";
import { FpIcon } from "@/components/FpIcon";
import { useActiveChild } from "@/lib/use-active-child";
import {
  PUSH_KEY,
  currentSubscription,
  pushSupport,
  turnOffReminders,
  turnOnReminders,
  type PushSupport,
} from "@/lib/push-client";
import {
  getReminderHourAction,
  sendSampleReminderAction,
  setReminderHourAction,
} from "@/lib/push-actions";
import { DEFAULT_REMINDER_HOUR, REMINDER_TIMES } from "@/lib/reminder-times";

const noopSubscribe = () => () => {};
const BLOCKED =
  "Notifications are blocked for Ms. Feather Pop on this device. Allow them in your phone or browser settings, then try again.";

export function ReminderSettings() {
  const { active } = useActiveChild();
  // null until the browser has been checked (server render / hydration).
  const support = useSyncExternalStore<PushSupport | null>(noopSubscribe, pushSupport, () => null);
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [hour, setHour] = useState<number>(DEFAULT_REMINDER_HOUR);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const sub = await currentSubscription();
      const saved = sub ? await getReminderHourAction(sub.endpoint).catch(() => null) : null;
      if (!alive) return;
      // On only when the browser AND the server both have this device.
      if (sub && saved !== null) {
        setEndpoint(sub.endpoint);
        setHour(saved);
      }
      setChecked(true);
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (!PUSH_KEY) return null;
  const who = active?.nickname ?? "your explorer";

  async function turnOn() {
    setBusy(true);
    setNote(null);
    const res = await turnOnReminders(hour);
    if (res.ok) {
      setEndpoint(res.endpoint);
      setNote("Reminders are on. Tap “Send a sample” to see one now.");
    } else if (res.reason === "blocked") {
      setNote(BLOCKED);
    } else {
      setNote(res.detail ?? "Reminders could not be turned on here. Please try again.");
    }
    setBusy(false);
  }

  async function turnOff() {
    setBusy(true);
    setNote(null);
    await turnOffReminders();
    setEndpoint(null);
    setNote("Reminders are off on this device.");
    setBusy(false);
  }

  async function pickHour(h: number) {
    if (!endpoint || h === hour) return;
    const before = hour;
    setHour(h);
    setNote(null);
    const res = await setReminderHourAction(endpoint, h);
    if (!res.ok) {
      setHour(before);
      setNote(res.reason);
    }
  }

  async function sample() {
    if (!endpoint) return;
    setBusy(true);
    setNote(null);
    const res = await sendSampleReminderAction(endpoint);
    setNote(res.ok ? "Sent! It should appear on this device in a few seconds." : res.reason);
    setBusy(false);
  }

  return (
    <section className="card reminder-card">
      <span className="kicker">
        <FpIcon name="bell" size={18} />
        Daily reminder
      </span>
      <h2 className="h-display mt-2 text-2xl">
        {endpoint ? "On for this device" : "A friendly nudge to play"}
      </h2>
      <p className="mt-2 text-[var(--ink-soft)]">
        One reminder a day about something that is waiting for {who}: an egg about to hatch, a
        place in the Word Race, today&apos;s gift. No reminder on a day they have already played.
      </p>

      {support === "ios-install" ? (
        <p className="reminder-note">
          On iPhone or iPad, add Ms. Feather Pop to your Home Screen first (tap Share, then
          &ldquo;Add to Home Screen&rdquo;) and open it from there. Then come back to this page.
        </p>
      ) : support === "unsupported" ? (
        <p className="reminder-note">
          This browser can&apos;t show reminders. Try Chrome on an Android phone, or the Ms.
          Feather Pop app.
        </p>
      ) : !checked || support === null ? (
        <p className="reminder-note" aria-busy="true">
          Checking this device…
        </p>
      ) : endpoint ? (
        <>
          <div className="reminder-times" role="group" aria-label="Reminder time">
            {REMINDER_TIMES.map((t) => (
              <button
                key={t.hour}
                type="button"
                className={`reminder-time ${hour === t.hour ? "is-on" : ""}`}
                aria-pressed={hour === t.hour}
                onClick={() => pickHour(t.hour)}
              >
                {t.label}
                <small>{t.when}</small>
              </button>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className="btn btn-gold btn-sm" onClick={sample} disabled={busy}>
              <Send aria-hidden className="h-4 w-4" />
              Send a sample
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={turnOff} disabled={busy}>
              <FpIcon name="bellOff" size={18} />
              Turn off
            </button>
          </div>
        </>
      ) : (
        <button type="button" className="btn btn-gold btn-sm mt-4" onClick={turnOn} disabled={busy}>
          <FpIcon name="bell" size={18} />
          {busy ? "Turning on…" : "Turn on reminders"}
        </button>
      )}

      {note ? (
        <p className="reminder-note" role="status">
          {note}
        </p>
      ) : null}
    </section>
  );
}
