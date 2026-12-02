"use client";

import { useState, useTransition } from "react";
import { settleLastWeekAction } from "@/lib/leaderboard-actions";

/** Owner fallback: settle last week + send gifts now. */
export function SettleWeekButton() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <span className="lb-settle">
      <button
        type="button"
        className="btn btn-gold btn-sm"
        disabled={pending}
        onClick={() => {
          if (!window.confirm("Settle last week now and send the top 3 their feather gifts?")) return;
          start(async () => setMsg((await settleLastWeekAction()).message));
        }}
      >
        {pending ? "Settling…" : "Settle last week now"}
      </button>
      {msg ? <span className="lb-settle-msg">{msg}</span> : null}
    </span>
  );
}
