"use client";

import { useEffect, useRef, useState } from "react";
import { Sparkles, X } from "lucide-react";
import type { HatchedCharacter, HatchedEntry, EggColor } from "@/lib/child-profile";
import { Confetti } from "@/components/Confetti";
import { EggSvg } from "@/components/eggs/EggSvg";
import { CreatureIcon } from "@/components/eggs/CreatureIcon";
import { childCheer, eagleVoice, fanfare, pop, wordReveal } from "@/lib/audio";

const CHARACTER_META: Record<
  HatchedCharacter,
  { name: string; rarity: "common" | "rare" | "ultra"; tag: string }
> = {
  "baby-eagle":      { name: "Baby Eagle",      rarity: "common", tag: "Brave little flier" },
  "baby-peacock":    { name: "Baby Peacock",    rarity: "common", tag: "Fancy feathers" },
  "baby-bunny":      { name: "Baby Bunny",      rarity: "common", tag: "Hop hop hop!" },
  "baby-butterfly":  { name: "Baby Butterfly",  rarity: "common", tag: "Wings of color" },
  "rainbow-peacock": { name: "Rainbow Peacock", rarity: "rare",   tag: "Rare rainbow!" },
  "feather-dragon":  { name: "Feather Dragon",  rarity: "rare",   tag: "Mythical & magic" },
  "sparkle-unicorn": { name: "Sparkle Unicorn", rarity: "rare",   tag: "Sparkle magic!" },
  "golden-eagle":    { name: "GOLDEN EAGLE",    rarity: "ultra",  tag: "ULTRA RARE!" },
};

const COLOR_HEX: Record<EggColor, string> = {
  purple:  "#a86bff",
  blue:    "#7ad3ff",
  pink:    "#ff7ab8",
  gold:    "#ffd14a",
  rainbow: "#b13bff", // primary; rainbow rendered via gradient
  silver:  "#cfd6e6",
};

export function EggHatchReveal({
  hatched,
  onClose,
}: {
  hatched: HatchedEntry;
  onClose: () => void;
}) {
  const meta = CHARACTER_META[hatched.character];
  const color = COLOR_HEX[hatched.color];

  // Primary: the AI-generated egg-crack clip. Falls back to the SVG egg only
  // if the video genuinely fails to load or autoplay is blocked.
  const [videoOk, setVideoOk] = useState(true);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Don't show the creature until the egg has cracked in the video (~2s in).
  // Using a JS timer is more reliable than CSS animation-fill-mode on mobile.
  const [creatureVisible, setCreatureVisible] = useState(false);

  useEffect(() => {
    // React's `muted` attribute doesn't reliably set the DOM property, which
    // makes mobile browsers block autoplay — set it directly and kick play().
    const v = videoRef.current;
    if (v) {
      v.muted = true;
      v.play?.().catch(() => setVideoOk(false));
    }
  }, [videoOk]);

  useEffect(() => {
    // Reveal the creature after the egg cracks in the video.
    const t = window.setTimeout(() => setCreatureVisible(true), 2100);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    pop();
    window.setTimeout(() => wordReveal(), 200);
    window.setTimeout(() => fanfare(), 800);
    if (meta.rarity === "ultra") {
      window.setTimeout(() => eagleVoice(), 1400);
    }
    window.setTimeout(() => childCheer(), 1800);
  }, [meta.rarity]);

  return (
    <div className="egg-hatch" role="dialog" aria-labelledby="egg-hatch-title">
      <Confetti trigger={Date.now()} pieces={80} />
      <div className={`egg-hatch-rays is-${meta.rarity}`} aria-hidden />
      <div className={`egg-hatch-card is-${meta.rarity}`} style={{ ["--egg" as string]: color }}>
        <button
          type="button"
          className="egg-hatch-close"
          onClick={onClose}
          aria-label="Close"
        >
          <X aria-hidden className="h-5 w-5" />
        </button>
        <p className="egg-hatch-kicker">
          <Sparkles aria-hidden className="h-4 w-4" />
          Your egg hatched!
        </p>
        <div className="egg-hatch-art">
          {videoOk ? (
            <>
              <span className="egg-hatch-video-glow" aria-hidden />
              <video
                ref={videoRef}
                className="egg-hatch-video"
                autoPlay
                muted
                playsInline
                preload="auto"
                onError={() => setVideoOk(false)}
                src="/media/eggs/egg-hatch.mp4"
              />
              {creatureVisible && (
                <span className="egg-hatch-creature over-video" aria-hidden>
                  <CreatureIcon character={hatched.character} />
                </span>
              )}
            </>
          ) : (
            <>
              <span className="egg-hatch-glow" aria-hidden />
              <span className="egg-hatch-eggwrap" aria-hidden>
                <EggSvg color={hatched.color} crackLevel={4} size={132} />
              </span>
              <span className="egg-hatch-creature" aria-hidden>
                <CreatureIcon character={hatched.character} />
              </span>
            </>
          )}
        </div>
        <h2 id="egg-hatch-title" className={`egg-hatch-name is-${meta.rarity}`}>
          {meta.name}
        </h2>
        <p className="egg-hatch-tag">{meta.tag}</p>
        <p className="egg-hatch-meta">
          From a <strong style={{ color }}>{hatched.color}</strong> egg ·
          {" "}{hatched.wordsRead} words read · +1 free spin earned
        </p>
        <button type="button" onClick={onClose} className="btn btn-gold btn-lg btn-pulse">
          Awesome — keep reading!
        </button>
      </div>
    </div>
  );
}
