"use client";

// Ms. Feather Pop on her stage in the sky: the welcome on the sign-in and
// sign-up pages (a slim banner on phones, so the form stays on screen; the
// full square stage beside the form on wide screens). Home uses the same
// scene as a full-screen lobby (HomeLobby.tsx). The moving touches come from
// stage-fx.tsx.

import { useEffect, useState } from "react";
import { preload } from "react-dom";
import { MsFeatherPopAvatar } from "@/components/MsFeatherPopAvatar";
import type { FeatherPopPose } from "@/components/MsFeatherPopAvatar";
import { childGiggle } from "@/lib/audio";
import { FallingFeathers, Twinkles, useStarBurst } from "@/components/home/stage-fx";

type Sky = "day" | "night";

export function MagicStage({
  sky,
  pose,
  title,
  subtitle,
  banner = false,
}: {
  sky: Sky;
  pose: FeatherPopPose;
  /** The big line and the smaller gold line under it. */
  title: string;
  subtitle?: string;
  /** On phones: a wide, short strip with the words beside her instead of above. */
  banner?: boolean;
}) {
  // The scene is a CSS background, which browsers find late. Ask for it up
  // front so it arrives together with her.
  preload(`/media/home/stage-${sky}.webp`, { as: "image", fetchPriority: "high" });

  const { layerRef, burst } = useStarBurst();
  const [cheering, setCheering] = useState(false);

  // Fetch her cheer ahead of time, so tapping her answers at once.
  useEffect(() => {
    for (const file of ["still", "sprite"]) {
      const img = new window.Image();
      img.src = `/media/avatars/feather-pop-cheer.${file}.webp`;
    }
  }, []);

  function tapHero(e: React.PointerEvent<HTMLButtonElement>) {
    e.stopPropagation();
    if (cheering) return;
    setCheering(true);
    childGiggle();
    window.setTimeout(() => setCheering(false), 1900);
  }

  return (
    <div className={`magic-stage is-${sky} ${banner ? "is-banner" : ""}`} onPointerDown={burst}>
      {/* Light: sun rays by day, the moon's glow and shooting stars at night. */}
      {sky === "day" ? (
        <span className="magic-rays" aria-hidden />
      ) : (
        <>
          <span className="magic-moon" aria-hidden />
          <span className="magic-shoot magic-shoot-1" aria-hidden />
          <span className="magic-shoot magic-shoot-2" aria-hidden />
        </>
      )}

      <Twinkles />
      <FallingFeathers />

      <div className="magic-title-wrap">
        <h1 className="magic-title">
          <span className="magic-title-main" data-text={title}>
            {title}
          </span>
          {subtitle ? (
            <span className={`magic-title-sub ${subtitle.length > 12 ? "is-long" : ""}`} data-text={subtitle}>
              {subtitle}
            </span>
          ) : null}
        </h1>
      </div>

      {/* Her glow, the ring of stars around her, and her shadow on the stage. */}
      <span className="magic-aura" aria-hidden />
      <span className="magic-orbit" aria-hidden>
        <i />
        <i />
        <i />
        <i />
        <i />
      </span>
      <span className="magic-shadow" aria-hidden />
      <button
        type="button"
        className={`magic-hero ${cheering ? "is-cheering" : ""}`}
        onPointerDown={tapHero}
        aria-label="Say hi to Ms. Feather Pop"
      >
        <span className="magic-hero-art">
          <MsFeatherPopAvatar pose={cheering ? "cheer" : pose} size={164} eager />
        </span>
      </button>

      <div className="magic-taps" ref={layerRef} aria-hidden />
    </div>
  );
}
