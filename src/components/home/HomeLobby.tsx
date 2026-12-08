"use client";

// Home, as a game lobby: one fixed screen, no header and no scrolling.
//
//   top        the explorer, their feathers, sound and the account button,
//              floating on the scene; under them the level bar
//   middle     Ms. Feather Pop on her stage
//   two sides  the things to do and collect, as icon buttons with a short
//              label under each (leaderboard, challenge, gift, spin…)
//   bottom     one big PLAY button, above the app's menu
//
// The scene is the same stage as the sign-in pages (stage-fx.tsx has the
// moving touches). Everything is placed from a few lengths set in CSS
// (.home-lobby), so it fits a small phone and a tall one alike.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { preload } from "react-dom";
import { Play } from "lucide-react";
import { AccountMenu } from "@/components/AccountMenu";
import { FpIcon, type FpIconName } from "@/components/FpIcon";
import { MsFeatherPopAvatar } from "@/components/MsFeatherPopAvatar";
import { SoundToggle } from "@/components/SoundToggle";
import { FallingFeathers, Twinkles, useStarBurst } from "@/components/home/stage-fx";
import { LeaderboardWinCard } from "@/components/leaderboard/LeaderboardWinCard";
import { WORDS_TO_HATCH, hatchWordsForEgg } from "@/lib/child-profile";
import { claimDailyGiftAction } from "@/lib/child-progress-actions";
import { levelProgress } from "@/lib/explorer-level";
import type { HomeScene } from "@/lib/home-sky";
import { shouldOfferReminders, snoozeReminderOffer, turnOnReminders } from "@/lib/push-client";
import { useActiveChild } from "@/lib/use-active-child";
import { useIsAndroidApp } from "@/lib/use-android-app";
import { useMembership } from "@/lib/use-membership";
import {
  childCheer,
  childGiggle,
  fanfare,
  isMusicEnabled,
  pop,
  setMusicEnabled,
  startMusic,
  unlockVoiceClips,
  warmMusic,
} from "@/lib/audio";

const noopSubscribe = () => () => {};
/**
 * Today as the server counts it. The gift is handed out by the server, whose
 * clock is on UTC, so the button uses the same day and agrees with what a tap
 * would do.
 */
function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

/** One of the buttons down the sides. */
function SideItem({
  icon,
  label,
  href,
  onClick,
  badge,
  extra,
  done,
}: {
  icon: FpIconName;
  /** A word or two under the icon. */
  label: string;
  href?: string;
  onClick?: () => void;
  /** A small red marker: something is waiting. */
  badge?: string;
  /** Dropped first when the screen is short. */
  extra?: boolean;
  done?: boolean;
}) {
  const inner = (
    <>
      <span className="lobby-item-icon">
        <FpIcon name={icon} size="100%" />
        {badge ? <em>{badge}</em> : null}
      </span>
      <span className="lobby-item-label">{label}</span>
    </>
  );
  const className = `lobby-item ${extra ? "is-extra" : ""} ${done ? "is-done" : ""}`;
  return href ? (
    <Link href={href} className={className}>
      {inner}
    </Link>
  ) : (
    <button type="button" className={className} onClick={onClick}>
      {inner}
    </button>
  );
}

export function HomeLobby({ scene, raceDaysLeft }: { scene: HomeScene; raceDaysLeft: number }) {
  const router = useRouter();
  const { active, progress } = useActiveChild();
  const { membership, isMember } = useMembership();
  const inApp = useIsAndroidApp();
  const { layerRef, burst } = useStarBurst();
  const [cheering, setCheering] = useState(false);
  const [gift, setGift] = useState<{ featherPop: number; freeSpin: boolean } | null>(null);
  const [giftBusy, setGiftBusy] = useState(false);
  // Set once today's gift is known to be gone, so the button does not flip back while the saved progress catches up.
  const [giftTaken, setGiftTaken] = useState(false);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const [bell, setBell] = useState<"hidden" | "ask" | "busy">("hidden");
  // Null until the browser has taken over.
  const today = useSyncExternalStore<string | null>(noopSubscribe, todayKey, () => null);

  preload(`/media/home/stage-${scene.sky}.webp`, { as: "image", fetchPriority: "high" });

  // Warm up what the next tap needs: her cheer, Feather Match's pictures, and
  // (a moment later, once this screen has settled) the music.
  useEffect(() => {
    const warm = [
      "/media/avatars/feather-pop-cheer.still.webp",
      "/media/avatars/feather-pop-cheer.sprite.webp",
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
    for (const src of warm) {
      const img = new window.Image();
      img.src = src;
    }
    const id = window.setTimeout(warmMusic, 2500);
    return () => window.clearTimeout(id);
  }, []);

  // Offer the daily reminder as a small bell, only where it can be turned on.
  useEffect(() => {
    let alive = true;
    shouldOfferReminders().then((offer) => {
      if (alive && offer) setBell("ask");
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  const say = (text: string) => setToast({ id: Date.now(), text });

  function handlePlay() {
    pop();
    // This tap is the user gesture that unlocks sound, primes the voice clips
    // (so iOS will play them later) and starts the music.
    if (!isMusicEnabled()) setMusicEnabled(true);
    unlockVoiceClips();
    startMusic();
    router.push("/sort");
  }

  function tapHero(e: React.PointerEvent<HTMLButtonElement>) {
    e.stopPropagation();
    if (cheering) return;
    setCheering(true);
    childGiggle();
    window.setTimeout(() => setCheering(false), 1900);
  }

  /** Stars and a chime for a tap on the scene itself, not on a button. */
  function tapScene(e: React.PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("a, button, .cl-userButtonTrigger, .lobby-card, .lobby-win")) return;
    burst(e);
  }

  const giftOpened = giftTaken || (today !== null && (progress.dailyGiftDates ?? []).includes(today));
  async function openGift() {
    if (giftBusy) return;
    if (giftOpened) return say("Come back tomorrow for a new gift!");
    setGiftBusy(true);
    pop();
    const res = await claimDailyGiftAction().catch(() => null);
    setGiftBusy(false);
    if (res?.ok) {
      setGiftTaken(true);
      setGift({ featherPop: res.featherPop, freeSpin: res.freeSpin });
      fanfare();
      window.setTimeout(() => childCheer(), 600);
    } else if (res?.reason === "Already opened today.") {
      setGiftTaken(true);
      say("Come back tomorrow for a new gift!");
    } else {
      say("Could not open the gift. Try again.");
    }
  }

  async function turnOnBell() {
    setBell("busy");
    const res = await turnOnReminders();
    if (res.ok) {
      setBell("hidden");
      say("Daily reminder is on. Change the time in Account.");
    } else if (res.reason === "blocked") {
      snoozeReminderOffer();
      setBell("hidden");
      say("Notifications are blocked on this device.");
    } else {
      setBell("ask");
      say("Could not turn the reminder on. Try again.");
    }
  }

  const level = levelProgress(progress.wordsFound ?? 0);
  const spins = progress.freeSpins ?? 0;
  const egg = progress.egg;
  const eggLeft = egg
    ? Math.max(1, (egg.wordsToHatch ?? WORDS_TO_HATCH) - ((progress.wordsFound ?? 0) - egg.wordsAtStart))
    : hatchWordsForEgg((progress.hatched ?? []).length);
  // Subscribers go straight to where they manage or cancel; everyone else to the plans.
  const hasPlan = Boolean(membership.stripeCustomerId) && ["active", "trialing", "past_due"].includes(membership.status);

  return (
    <div className={`home-lobby is-${scene.sky}`} onPointerDown={tapScene}>
      <div className="lobby-art" aria-hidden />
      {scene.sky === "day" ? (
        <span className="lobby-rays" aria-hidden />
      ) : (
        <>
          <span className="lobby-moon" aria-hidden />
          <span className="magic-shoot magic-shoot-1" aria-hidden />
          <span className="magic-shoot magic-shoot-2" aria-hidden />
        </>
      )}
      <Twinkles />
      <FallingFeathers />

      <span className="lobby-aura" aria-hidden />
      <span className="lobby-shadow" aria-hidden />
      <button
        type="button"
        className={`lobby-hero ${cheering ? "is-cheering" : ""}`}
        onPointerDown={tapHero}
        aria-label="Say hi to Ms. Feather Pop"
      >
        <MsFeatherPopAvatar pose={cheering ? "cheer" : scene.pose} fill eager />
      </button>

      <div className="lobby-frame">
        <div className="lobby-hud">
          <Link href="/account/profiles" className="lobby-profile" aria-label={active ? `${active.nickname}: change explorer` : "Pick an explorer"}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/media/avatars/${active?.avatar ?? "kid-ari"}-wave.png`} alt="" width={96} height={96} />
            <span>{active?.nickname ?? "Explorer"}</span>
          </Link>
          <Link href="/rewards" className="lobby-count" aria-label={`${progress.featherPop} feathers. Open prizes.`}>
            <FpIcon name="feather" size={26} />
            <b>{progress.featherPop.toLocaleString("en-US")}</b>
          </Link>
          <span className="lobby-hud-gap" />
          {bell !== "hidden" ? (
            <button type="button" className="icon-btn" onClick={turnOnBell} disabled={bell === "busy"} aria-label="Turn on a daily reminder">
              <FpIcon name="bell" size={22} />
            </button>
          ) : null}
          <SoundToggle />
          <AccountMenu />
        </div>

        <Link href="/progress" className="lobby-level" aria-label={`Level ${level.level}, ${level.title}. ${level.into} of ${level.need} words to the next level.`}>
          <span className="lobby-level-badge">
            <FpIcon name="star" size="100%" />
            <b>{level.level}</b>
          </span>
          <span className="lobby-level-track">
            <i style={{ width: `${Math.max(6, level.pct)}%` }} />
            <span>
              {level.into} / {level.need} words to level {level.level + 1}
            </span>
          </span>
        </Link>

        <h1 className="lobby-title">
          <span className="lobby-title-main" data-text="Ms. Feather Pop">
            Ms. Feather Pop
          </span>
          <span className="lobby-title-sub" data-text="Where the Magic Begins">
            Where the Magic Begins
          </span>
        </h1>

        <nav className="lobby-side is-left" aria-label="Play with others">
          <SideItem icon="trophy" label={`${raceDaysLeft}d left`} href="/leaderboard" />
          <SideItem icon="versus" label="Challenge" href="/play/challenge" />
          <SideItem icon="hunt" label="Park Hunt" href="/park-hunt" />
          <SideItem icon="book" label="Story" href="/story" extra />
        </nav>

        <nav className="lobby-side is-right" aria-label="Gifts and collections">
          <SideItem
            icon="gift"
            label={today === null ? "Gift" : giftOpened ? "Tomorrow" : "Open!"}
            onClick={openGift}
            badge={today !== null && !giftOpened ? "!" : undefined}
            done={giftOpened}
          />
          <SideItem icon="wheel" label={spins > 0 ? `${spins} free` : "Spin"} href="/spin" badge={spins > 0 ? String(spins) : undefined} />
          <SideItem icon="egg" label={`${eggLeft} to go`} href="/collection-book" />
          {inApp === false ? (
            <SideItem icon="crown" label={hasPlan ? "My plan" : isMember ? "Member" : "Join"} href={hasPlan ? "/account" : "/membership"} extra />
          ) : null}
        </nav>

        <button type="button" className="lobby-play" onClick={handlePlay} aria-label="Play">
          <Play aria-hidden className="h-7 w-7 fill-current" />
          <span>PLAY</span>
        </button>

        {toast ? (
          <div key={toast.id} className="lobby-toast" role="status">
            {toast.text}
          </div>
        ) : null}

        {gift ? (
          <div className="lobby-card" role="dialog" aria-label="Daily Gift">
            <FpIcon name="party" size={56} />
            <strong>Daily Gift opened!</strong>
            <span>
              <FpIcon name="feather" size={22} /> +{gift.featherPop} FeatherPop
              {gift.freeSpin ? " and a free spin!" : ""}
            </span>
            <button type="button" className="lobby-card-btn" onClick={() => setGift(null)}>
              Yay!
            </button>
          </div>
        ) : null}

        {/* The "you placed in the Word Race" card, when there is one to show. */}
        <div className="lobby-win">
          <LeaderboardWinCard />
        </div>
      </div>

      <div className="magic-taps" ref={layerRef} aria-hidden />
    </div>
  );
}
