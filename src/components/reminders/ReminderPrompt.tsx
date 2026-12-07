"use client";

// Home: a slim offer to turn the daily reminder on. It only appears once
// today's Daily Gift has been opened, so it takes the gift card's place and
// Home never gets taller. Dismissing it hides it for two weeks.

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useActiveChild } from "@/lib/use-active-child";
import { FpIcon } from "@/components/FpIcon";
import {
  shouldOfferReminders,
  snoozeReminderOffer,
  turnOnReminders,
} from "@/lib/push-client";

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, "0")}-${`${d.getDate()}`.padStart(2, "0")}`;
}

type View = "hidden" | "ask" | "busy" | "on" | "blocked";

export function ReminderPrompt() {
  const { active, progress } = useActiveChild();
  // Decided once, when Home opens: the offer waits for a visit where the gift
  // is already open, so it never sits next to the gift card.
  const [giftOpened] = useState(() => (progress.dailyGiftDates ?? []).includes(todayKey()));
  const [view, setView] = useState<View>("hidden");

  useEffect(() => {
    if (!giftOpened) return;
    let alive = true;
    shouldOfferReminders().then((offer) => {
      if (alive && offer) setView("ask");
    });
    return () => {
      alive = false;
    };
  }, [giftOpened]);

  if (!active || view === "hidden") return null;

  async function turnOn() {
    setView("busy");
    const res = await turnOnReminders();
    if (res.ok) {
      setView("on");
    } else if (res.reason === "blocked") {
      snoozeReminderOffer();
      setView("blocked");
    } else {
      setView("ask");
    }
  }

  function dismiss() {
    snoozeReminderOffer();
    setView("hidden");
  }

  if (view === "on" || view === "blocked") {
    return (
      <div className="reminder-prompt is-done" role="status">
        <span className="reminder-prompt-icon" aria-hidden>
          <FpIcon name={view === "on" ? "check" : "bellOff"} size="1.25em" />
        </span>
        <span className="reminder-prompt-text">
          <strong>{view === "on" ? "Reminders are on" : "Notifications are blocked"}</strong>
          <small>
            {view === "on"
              ? "Change the time in Account."
              : "Allow them in your phone settings."}
          </small>
        </span>
      </div>
    );
  }

  return (
    <div className="reminder-prompt" role="group" aria-label="Daily reminder">
      <span className="reminder-prompt-icon" aria-hidden>
        <FpIcon name="bell" size="1.25em" />
      </span>
      <span className="reminder-prompt-text">
        <strong>Daily reminder</strong>
        <small>One nudge a day</small>
      </span>
      <button type="button" className="reminder-prompt-yes" onClick={turnOn} disabled={view === "busy"}>
        {view === "busy" ? "…" : "Turn on"}
      </button>
      <button type="button" className="reminder-prompt-no" onClick={dismiss} aria-label="Not now">
        <X aria-hidden className="h-4 w-4" />
      </button>
    </div>
  );
}
