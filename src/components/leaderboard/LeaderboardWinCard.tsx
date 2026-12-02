"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useActiveChild } from "@/lib/use-active-child";
import { markLeaderboardWinsSeenAction } from "@/lib/child-progress-actions";

const PLACE = ["1st", "2nd", "3rd"];
const MEDAL = ["🥇", "🥈", "🥉"];

/** Home celebration when the active child placed top 3 in the Weekly Word Race. */
export function LeaderboardWinCard() {
  const { progress } = useActiveChild();
  const [hidden, setHidden] = useState(false);
  const [, start] = useTransition();
  const win = (progress.leaderboardWins ?? []).find((w) => !w.seen);
  if (!win || hidden) return null;
  return (
    <div className="lb-win-card card" role="status">
      <span className="lb-win-medal" aria-hidden>{MEDAL[win.place - 1]}</span>
      <div>
        <strong className="h-display text-xl">You came {PLACE[win.place - 1]} in the Weekly Word Race!</strong>
        <p>
          {win.words} words last week — here are <strong>+{win.feathers} feathers</strong> 🪶
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-gold btn-sm"
            onClick={() => {
              setHidden(true);
              start(() => markLeaderboardWinsSeenAction());
            }}
          >
            Yay! Collect
          </button>
          <Link href="/leaderboard" className="btn btn-ghost btn-sm">See leaderboard</Link>
        </div>
      </div>
    </div>
  );
}
