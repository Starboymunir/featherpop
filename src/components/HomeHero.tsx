"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Play } from "lucide-react";
import { useActiveChild } from "@/lib/use-active-child";
import { MagicStage } from "@/components/home/MagicStage";
import { FpIcon } from "@/components/FpIcon";
import type { HomeScene } from "@/lib/home-sky";
import { DailyGiftCard } from "@/components/DailyGiftCard";
import { ReminderPrompt } from "@/components/reminders/ReminderPrompt";
import { LeaderboardWinCard } from "@/components/leaderboard/LeaderboardWinCard";
import { ExplorerLevelBar } from "@/components/ExplorerLevelBar";
import { ManageSubscriptionButton } from "@/components/ManageSubscriptionButton";
import { useMembership } from "@/lib/use-membership";
import { WebOnly } from "@/lib/use-android-app";
import {
  isMusicEnabled,
  pop,
  setMusicEnabled,
  startMusic,
  unlockVoiceClips,
} from "@/lib/audio";

export function HomeHero({ scene }: { scene: HomeScene }) {
  const router = useRouter();
  const { active } = useActiveChild();
  const { membership } = useMembership();
  // Parents with a real Stripe subscription get a one-tap way to manage or
  // cancel it right from home (client request: make cancelling easy).
  const hasSubscription =
    Boolean(membership.stripeCustomerId) &&
    ["active", "trialing", "past_due"].includes(membership.status);

  function handlePlay() {
    pop();
    // This tap is the user gesture that:
    //   1. Unlocks the WebAudio context (used for synthesized SFX).
    //   2. Primes the HTMLAudio voice clips so iOS Safari will allow
    //      them to play later from non-gesture handlers.
    //   3. Starts the procedural music loop.
    if (!isMusicEnabled()) setMusicEnabled(true);
    unlockVoiceClips();
    startMusic();
    router.push("/sort");
  }

  // Pre-warm the sort assets the moment the home page renders so the bird
  // and spider are in the browser cache when the child reaches them, not
  // a fresh network fetch in the middle of the celebration.
  useEffect(() => {
    const preload = [
      "/media/sort/bg-sort.png",
      "/media/sort/bird-fly.png",
      "/media/sort/bird-fly-frames.png",
      "/media/sort/banner-parchment.png",
      "/media/sort/spider-creep.png",
      "/media/sort/spider-eating.png",
      ...["falcon", "courage", "wind", "confidence", "wisdom", "joy"].flatMap((t) => [
        `/media/sort/feather-${t}.png`,
        `/media/sort/nest-${t}.png`,
      ]),
    ];
    preload.forEach((src) => {
      const img = new Image();
      img.src = src;
    });
  }, []);

  return (
    <section className="hero-home hero-home-magic">
      <MagicStage
        sky={scene.sky}
        pose={scene.pose}
        title="Ms. Feather Pop"
        subtitle="Where the Magic Begins"
        kicker={
          <>
            <FpIcon name="sparkle" size={18} />
            {scene.greeting}
            {active ? `, ${active.nickname}` : ""}
          </>
        }
      />

      {/* Play comes straight after the stage, rising out of its clouds, so it
          is on screen without scrolling even on a small phone. */}
      <div className="home-play-wrap">
        <i className="home-play-spark home-play-spark-1" aria-hidden />
        <i className="home-play-spark home-play-spark-2" aria-hidden />
        <i className="home-play-spark home-play-spark-3" aria-hidden />
        <i className="home-play-spark home-play-spark-4" aria-hidden />
        <button
          type="button"
          onClick={handlePlay}
          className="play-button"
          aria-label="Play"
        >
          <span className="play-button-ring" aria-hidden />
          <span className="play-button-ring play-button-ring-2" aria-hidden />
          <span className="play-button-icon">
            <Play aria-hidden className="h-12 w-12 fill-current" />
          </span>
          <span className="play-button-text">PLAY</span>
        </button>
      </div>

      <ExplorerLevelBar />

      <LeaderboardWinCard />

      <DailyGiftCard />

      <ReminderPrompt />

      <div className="home-secondary-links">
        <Link href="/leaderboard" className="home-secondary-link is-trophy">
          <FpIcon name="trophy" size={24} /> Leaderboard
        </Link>
        <Link href="/progress" className="home-secondary-link">
          <FpIcon name="progress" size={24} /> My Progress
        </Link>
        <Link href="/membership" className="home-secondary-link is-gold">
          <FpIcon name="crown" size={24} /> Membership
        </Link>
      </div>

      {hasSubscription ? (
        <WebOnly>
          <div className="home-manage-sub">
            <ManageSubscriptionButton />
          </div>
        </WebOnly>
      ) : null}
    </section>
  );
}
