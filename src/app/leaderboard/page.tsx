import Link from "next/link";
import { auth, currentUser } from "@clerk/nextjs/server";
import { FpIcon, type FpIconName } from "@/components/FpIcon";
import {
  WEEKLY_PRIZES,
  currentWeekKey,
  daysLeftInWeek,
  getLeaderboardHistory,
  letterPopBoard,
  monthLabel,
  monthKeyOf,
  monthlyParkHuntBoard,
  previousWeekKey,
  weeklyBoard,
  type BoardEntry,
  type Viewer,
} from "@/lib/leaderboard";
import type { ChildProgress } from "@/lib/child-profile";
import { getMembership, isMemberActive } from "@/lib/membership";
import { isOwner } from "@/lib/owner";
import { AppOnly, WebOnly } from "@/lib/use-android-app";
import { SettleWeekButton } from "@/components/leaderboard/SettleWeekButton";

export const metadata = { title: "Leaderboards" };
export const dynamic = "force-dynamic";

const MEDALS: FpIconName[] = ["medal1", "medal2", "medal3"];
const SHOW = 20;

function fmtWeek(key: string) {
  const d = new Date(`${key}T12:00:00`);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function avatarSrc(avatar?: string) {
  return `/media/avatars/${avatar ?? "kid-ari"}-idle.png`;
}

function Board({ entries, myUserId, unit }: { entries: BoardEntry[]; myUserId: string | null; unit: string }) {
  if (!entries.length) {
    return <p className="lb-empty">No one is on the board yet — be the first! <FpIcon name="feather" size="1.1em" /></p>;
  }
  const top = entries.slice(0, SHOW);
  // Show the viewer's own kids even if they're below the top 20.
  const mine = entries
    .map((e, i) => ({ e, rank: i + 1 }))
    .filter(({ e, rank }) => e.userId === myUserId && rank > SHOW);
  const row = (e: BoardEntry, rank: number) => (
    <li key={`${e.userId}-${e.childId}`} className={`lb-row ${e.userId === myUserId ? "is-me" : ""} ${rank <= 3 ? `is-top is-top-${rank}` : ""}`}>
      <span className="lb-rank">{rank <= 3 ? <FpIcon name={MEDALS[rank - 1]} size="1.25em" label={`Place ${rank}`} /> : rank}</span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="lb-avatar" src={avatarSrc(e.avatar)} alt="" width={44} height={44} />
      <span className="lb-name">
        {e.nickname}
        {e.userId === myUserId ? <em className="lb-you">you</em> : null}
        {e.note ? <small className="lb-note">{e.note}</small> : null}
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

function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/**
 * Free families are on the boards like everyone else, but only members can
 * see ranks. Instead of the list they get this card over a blurred preview.
 * (Inside the Android app there is no Subscribe button — see use-android-app.)
 */
function RankGate({
  entries,
  myUserId,
  unit,
  howTo = "Find words in any game to get on the board.",
}: {
  entries: BoardEntry[];
  myUserId: string | null;
  unit: string;
  /** What to do to get listed, shown when none of the viewer's children are on the board. */
  howTo?: string;
}) {
  const mine = entries.filter((e) => e.userId === myUserId).slice(0, 3);
  const names = joinNames(mine.map((e) => e.nickname));
  const onBoard = mine.length
    ? `${names} ${mine.length > 1 ? "are" : "is"} on the board!`
    : howTo;
  return (
    <div className="lb-gate">
      <div className="lb-gate-card">
        <div className="lb-gate-kids" aria-hidden>
          {mine.length ? (
            mine.map((e) => (
              <span key={e.childId} className="lb-gate-kid">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="lb-avatar" src={avatarSrc(e.avatar)} alt="" width={64} height={64} />
                <b>?</b>
              </span>
            ))
          ) : (
            <span className="lb-gate-lock">
              <FpIcon name="lock" size={32} />
            </span>
          )}
        </div>
        <WebOnly>
          <h2 className="h-display text-2xl">Subscribe to view your current rank</h2>
          <p>{onBoard} Members see every rank and can win the weekly feather gifts.</p>
          <Link href="/membership" className="btn btn-gold btn-lg">
            <FpIcon name="crown" size={24} />
            Subscribe
          </Link>
        </WebOnly>
        <AppOnly>
          <h2 className="h-display text-2xl">Members can view their current rank</h2>
          <p>{onBoard} Members see every rank and can win the weekly feather gifts.</p>
        </AppOnly>
      </div>
      {entries.length ? (
        // A blurred taste of the board. Decorative only: hidden from screen readers and not clickable.
        <div className="lb-blur" aria-hidden inert>
          <Board entries={entries.slice(0, 6)} myUserId={null} unit={unit} />
        </div>
      ) : null}
    </div>
  );
}

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ board?: string; by?: string }>;
}) {
  const { board, by } = await searchParams;
  const tab = board === "parkhunt" ? "parkhunt" : board === "letterpop" ? "letterpop" : "weekly";
  // Letter Pop has two rankings: all points added up (default) or the best single round.
  const letterPopBy = by === "best" ? "best" : "points";
  const [{ userId }, membership, owner, user] = await Promise.all([auth(), getMembership(), isOwner(), currentUser()]);
  // The viewer's own numbers, fresh: their row is never behind the cached scan.
  const me: Viewer | null = user
    ? { userId: user.id, progress: (user.privateMetadata?.childProgress ?? {}) as Record<string, ChildProgress> }
    : null;
  const member = isMemberActive(membership);
  // Free families are listed on the Weekly Word Race and Letter Pop boards but
  // cannot see ranks there. Park Hunt stays open to everyone, as before.
  const canSeeRanks = member || owner;

  const week = currentWeekKey();
  const lastWeek = previousWeekKey();
  const month = monthKeyOf();
  const [entries, history] = await Promise.all([
    tab === "weekly"
      ? weeklyBoard(week, false, me)
      : tab === "parkhunt"
        ? monthlyParkHuntBoard(month, me)
        : letterPopBoard(letterPopBy, me),
    getLeaderboardHistory(),
  ]);
  const lastWinners = history.find((h) => h.week === lastWeek);

  const daysLeft = daysLeftInWeek(week);
  const monthName = monthLabel(month);

  return (
    <main className="page lb-page">
      <header className="lb-header">
        <span className="kicker">
          <FpIcon name="trophy" size={18} />
          Leaderboards
        </span>
        <h1 className="h-display mt-2 text-3xl">
          <span className="h-gradient">Who&apos;s on top?</span>
        </h1>
      </header>

      <nav className="lb-tabs" aria-label="Leaderboards">
        <Link href="/leaderboard" className={`lb-tab ${tab === "weekly" ? "is-active" : ""}`}>
          <FpIcon name="crown" size={20} /> Weekly Word Race
        </Link>
        <Link href="/leaderboard?board=letterpop" className={`lb-tab ${tab === "letterpop" ? "is-active" : ""}`}>
          <FpIcon name="letter" size={20} /> Letter Pop Points
        </Link>
        <Link href="/leaderboard?board=parkhunt" className={`lb-tab ${tab === "parkhunt" ? "is-active" : ""}`}>
          <FpIcon name="hunt" size={20} /> Park Hunt · {monthName}
        </Link>
      </nav>

      {tab === "weekly" ? (
        <section className="card lb-card">
          <p className="lb-sub">
            Words found this week in every game. Ends in <strong>{daysLeft} {daysLeft === 1 ? "day" : "days"}</strong>.
            Members in the top 3 win a feather gift: <FpIcon name="medal1" size="1.2em" /> <strong>{WEEKLY_PRIZES[0]}</strong> · <FpIcon name="medal2" size="1.2em" />{" "}
            <strong>{WEEKLY_PRIZES[1]}</strong> · <FpIcon name="medal3" size="1.2em" /> <strong>{WEEKLY_PRIZES[2]}</strong> feathers!
          </p>
          {canSeeRanks ? (
            <Board entries={entries} myUserId={userId} unit="words" />
          ) : (
            <RankGate entries={entries} myUserId={userId} unit="words" />
          )}

          {lastWinners ? (
            <div className="lb-winners">
              <h2 className="h-display text-xl"><FpIcon name="trophy" size="1.1em" /> Last week&apos;s champions</h2>
              {lastWinners.winners.length ? (
                <ul>
                  {lastWinners.winners.map((w) => (
                    <li key={w.childId}>
                      <FpIcon name={MEDALS[w.place - 1]} size="1.3em" /> <strong>{w.nickname}</strong> — {w.words} words
                      {w.feathers > 0 ? ` · +${w.feathers} feathers` : ""}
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
              <br />
              Free players are listed too, but only members in the top 3 get the gift.
            </div>
          ) : null}
        </section>
      ) : tab === "letterpop" ? (
        <section className="card lb-card">
          <div className="lb-switch" role="group" aria-label="Rank Letter Pop by">
            <Link
              href="/leaderboard?board=letterpop"
              className={`lb-switch-btn ${letterPopBy === "points" ? "is-active" : ""}`}
              aria-current={letterPopBy === "points" ? "true" : undefined}
            >
              Total points
            </Link>
            <Link
              href="/leaderboard?board=letterpop&by=best"
              className={`lb-switch-btn ${letterPopBy === "best" ? "is-active" : ""}`}
              aria-current={letterPopBy === "best" ? "true" : undefined}
            >
              Best round
            </Link>
          </div>
          <p className="lb-sub">
            {letterPopBy === "points"
              ? "Every point scored in Letter Pop adds up here, round after round. This board never resets, so keep playing to climb!"
              : "The best single round each explorer has ever played. This board never resets — can you beat the record?"}
          </p>
          {canSeeRanks ? (
            <Board entries={entries} myUserId={userId} unit="points" />
          ) : (
            <RankGate entries={entries} myUserId={userId} unit="points" howTo="Play Letter Pop to get on the board." />
          )}
          <p className="lb-cta ch-links">
            <Link href="/play" className="btn btn-primary">
              <FpIcon name="letter" size={24} />
              Play Letter Pop
            </Link>
            <Link href="/play/challenge" className="btn btn-ghost">
              <FpIcon name="versus" size={24} />
              Challenge a player
            </Link>
          </p>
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
