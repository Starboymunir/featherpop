import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { Crown, MapPin, Trophy } from "lucide-react";
import {
  WEEKLY_PRIZES,
  currentWeekKey,
  daysLeftInWeek,
  getLeaderboardHistory,
  monthLabel,
  monthKeyOf,
  monthlyParkHuntBoard,
  previousWeekKey,
  weeklyBoard,
  type BoardEntry,
} from "@/lib/leaderboard";
import { getMembership, isMemberActive } from "@/lib/membership";
import { isOwner } from "@/lib/owner";
import { AppOnly, WebOnly } from "@/lib/use-android-app";
import { SettleWeekButton } from "@/components/leaderboard/SettleWeekButton";

export const metadata = { title: "Leaderboards" };
export const dynamic = "force-dynamic";

const MEDALS = ["🥇", "🥈", "🥉"];
const SHOW = 20;

function fmtWeek(key: string) {
  const d = new Date(`${key}T12:00:00`);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function Board({ entries, myUserId, unit }: { entries: BoardEntry[]; myUserId: string | null; unit: string }) {
  if (!entries.length) {
    return <p className="lb-empty">No one is on the board yet — be the first! 🪶</p>;
  }
  const top = entries.slice(0, SHOW);
  // Show the viewer's own kids even if they're below the top 20.
  const mine = entries
    .map((e, i) => ({ e, rank: i + 1 }))
    .filter(({ e, rank }) => e.userId === myUserId && rank > SHOW);
  const row = (e: BoardEntry, rank: number) => (
    <li key={`${e.userId}-${e.childId}`} className={`lb-row ${e.userId === myUserId ? "is-me" : ""} ${rank <= 3 ? `is-top is-top-${rank}` : ""}`}>
      <span className="lb-rank">{rank <= 3 ? MEDALS[rank - 1] : rank}</span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="lb-avatar" src={`/media/avatars/${e.avatar ?? "kid-ari"}-idle.png`} alt="" width={44} height={44} />
      <span className="lb-name">
        {e.nickname}
        {e.userId === myUserId ? <em className="lb-you">you</em> : null}
      </span>
      <span className="lb-score">
        {e.score.toLocaleString()} <small>{unit}</small>
      </span>
    </li>
  );
  return (
    <ol className="lb-list">
      {top.map((e, i) => row(e, i + 1))}
      {mine.length ? <li className="lb-gap" aria-hidden>⋯</li> : null}
      {mine.map(({ e, rank }) => row(e, rank))}
    </ol>
  );
}

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ board?: string }>;
}) {
  const { board } = await searchParams;
  const tab = board === "parkhunt" ? "parkhunt" : "weekly";
  const [{ userId }, membership, owner] = await Promise.all([auth(), getMembership(), isOwner()]);
  const member = isMemberActive(membership);

  const week = currentWeekKey();
  const lastWeek = previousWeekKey();
  const month = monthKeyOf();
  const [entries, history] = await Promise.all([
    tab === "weekly" ? weeklyBoard(week) : monthlyParkHuntBoard(month),
    getLeaderboardHistory(),
  ]);
  const lastWinners = history.find((h) => h.week === lastWeek);

  const daysLeft = daysLeftInWeek(week);
  const monthName = monthLabel(month);

  return (
    <main className="page lb-page">
      <header className="lb-header">
        <span className="kicker">
          <Trophy aria-hidden className="h-4 w-4" />
          Leaderboards
        </span>
        <h1 className="h-display mt-2 text-3xl">
          <span className="h-gradient">Who&apos;s on top?</span>
        </h1>
      </header>

      <nav className="lb-tabs" aria-label="Leaderboards">
        <Link href="/leaderboard" className={`lb-tab ${tab === "weekly" ? "is-active" : ""}`}>
          <Crown aria-hidden className="h-4 w-4" /> Weekly Word Race
        </Link>
        <Link href="/leaderboard?board=parkhunt" className={`lb-tab ${tab === "parkhunt" ? "is-active" : ""}`}>
          <MapPin aria-hidden className="h-4 w-4" /> Park Hunt · {monthName}
        </Link>
      </nav>

      {tab === "weekly" ? (
        <section className="card lb-card">
          <p className="lb-sub">
            Words found this week in every game. Ends in <strong>{daysLeft} {daysLeft === 1 ? "day" : "days"}</strong>.
            The top 3 win a feather gift: 🥇 <strong>{WEEKLY_PRIZES[0]}</strong> · 🥈{" "}
            <strong>{WEEKLY_PRIZES[1]}</strong> · 🥉 <strong>{WEEKLY_PRIZES[2]}</strong> feathers!
          </p>
          {!member && !owner ? (
            <div className="lb-locked">
              <strong>👑 The Weekly Word Race is for members.</strong>
              <WebOnly>
                {" "}
                <Link href="/membership" className="underline">
                  Become a member
                </Link>{" "}
                to race for feather gifts every week.
              </WebOnly>
              <AppOnly> Members race for feather gifts every week.</AppOnly>
            </div>
          ) : null}
          <Board entries={entries} myUserId={userId} unit="words" />

          {lastWinners ? (
            <div className="lb-winners">
              <h2 className="h-display text-xl">🏆 Last week&apos;s champions</h2>
              {lastWinners.winners.length ? (
                <ul>
                  {lastWinners.winners.map((w) => (
                    <li key={w.childId}>
                      {MEDALS[w.place - 1]} <strong>{w.nickname}</strong> — {w.words} words · +{w.feathers} feathers
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No race last week.</p>
              )}
            </div>
          ) : null}

          {owner ? (
            <div className="lb-owner">
              <strong>Owner:</strong>{" "}
              {lastWinners
                ? `Week of ${fmtWeek(lastWeek)} was settled and gifts were sent.`
                : `Week of ${fmtWeek(lastWeek)} hasn't been settled yet (it runs automatically every Monday).`}
              {!lastWinners ? <SettleWeekButton /> : null}
            </div>
          ) : null}
        </section>
      ) : (
        <section className="card lb-card">
          <p className="lb-sub">
            Words found by scanning Park Hunt QR stations in {monthName}. Starts fresh on the 1st!
          </p>
          <Board entries={entries} myUserId={userId} unit="found" />
        </section>
      )}
    </main>
  );
}
