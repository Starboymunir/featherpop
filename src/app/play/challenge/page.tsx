import Link from "next/link";
import { Crown, Gamepad2, Lock } from "lucide-react";
import { ChallengeLobby } from "@/components/challenge/ChallengeLobby";
import { getActiveChildProgress } from "@/lib/child-progress-actions";
import { loadAllFamilies } from "@/lib/leaderboard";
import { MAX_WAITING, buildLobby, getDuelViewer } from "@/lib/letter-pop-duel";
import { AppOnly, WebOnly } from "@/lib/use-android-app";

export const metadata = { title: "Letter Pop Challenge" };
export const dynamic = "force-dynamic";

const PITCH =
  "Two members play the very same Letter Pop board, 2 minutes each. The higher score wins!";

// Letter Pop Challenge: member against member on the same board. Not live:
// each player takes their two minutes whenever they like (see
// lib/letter-pop-duel.ts). Free families get a "members only" card; inside
// the Android app that card has no Subscribe button (see use-android-app).
export default async function ChallengePage() {
  const v = await getDuelViewer();

  if (!v || !v.member || !v.child) {
    return (
      <main className="page lb-page">
        <ChallengeHeader />
        <div className="lb-gate-card">
          <span className="lb-gate-lock">
            <Lock className="h-7 w-7" />
          </span>
          {v?.member ? (
            <>
              <h2 className="h-display text-2xl">Pick an explorer first</h2>
              <p>Choose who is playing, then come back to challenge a player.</p>
              <Link href="/" className="btn btn-gold btn-lg">
                Go home
              </Link>
            </>
          ) : (
            <>
              <WebOnly>
                <h2 className="h-display text-2xl">Subscribe to challenge other players</h2>
                <p>{PITCH}</p>
                <Link href="/membership" className="btn btn-gold btn-lg">
                  <Crown aria-hidden className="h-5 w-5" />
                  Subscribe
                </Link>
              </WebOnly>
              <AppOnly>
                <h2 className="h-display text-2xl">Members can challenge other players</h2>
                <p>{PITCH}</p>
              </AppOnly>
            </>
          )}
        </div>
        <p className="lb-cta">
          <Link href="/play" className="btn btn-ghost">
            <Gamepad2 aria-hidden className="h-4 w-4" />
            Play Letter Pop
          </Link>
        </p>
      </main>
    );
  }

  const [all, progress] = await Promise.all([loadAllFamilies(), getActiveChildProgress().catch(() => null)]);
  const lobby = buildLobby(all, { userId: v.userId, childId: v.child.id, store: v.store });

  return (
    <main className="page lb-page">
      <ChallengeLobby
        me={{ nickname: v.child.nickname, avatar: v.child.avatar }}
        open={lobby.open}
        mine={lobby.mine}
        maxWaiting={MAX_WAITING}
        initialBest={progress?.letterPopBest ?? 0}
        header={<ChallengeHeader />}
      />
    </main>
  );
}

function ChallengeHeader() {
  return (
    <header className="lb-header">
      <span className="kicker">
        <Gamepad2 aria-hidden className="h-4 w-4" />
        Letter Pop
      </span>
      <h1 className="h-display mt-2 text-3xl md:text-4xl">
        <span className="h-gradient">Challenge a player</span>
      </h1>
      <p className="ch-pitch">{PITCH}</p>
    </header>
  );
}
