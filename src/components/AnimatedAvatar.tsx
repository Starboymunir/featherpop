"use client";

import { useEffect, useState } from "react";

/**
 * A character picture that is on screen from the very first paint.
 *
 * `still` is a small image (for an animated character: the first frame of its
 * animation). It is part of the page's HTML, so the real character shows as
 * soon as the page does — there is no placeholder drawing and no empty box.
 *
 * If `sprite` (the animated sheet) is given, it is fetched in the background
 * and takes over once it has fully loaded. Nobody sees the hand-over: the
 * still IS the sheet's first frame, and it stays underneath for the length of
 * that frame.
 *
 * Sheets are 12 square frames side by side (scripts/video-to-sprite.mjs).
 */
const SPRITE_FRAMES = 12;
const SPRITE_DURATION_S = 1.4;

export function AnimatedAvatar({
  still,
  sprite,
  width,
  height,
  alt,
  className,
  style,
  eager = false,
}: {
  still: string;
  sprite?: string;
  width: number;
  height: number;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
  /** Fetch the still ahead of other images (for the first thing on a page). */
  eager?: boolean;
}) {
  // The sheet that has finished loading. Kept as its URL, so a change of pose
  // shows the new pose's still until that pose's own sheet is ready.
  const [ready, setReady] = useState<string | null>(null);

  useEffect(() => {
    if (!sprite) return;
    let cancelled = false;
    const img = new window.Image();
    const done = () => {
      if (!cancelled) setReady(sprite);
    };
    img.src = sprite;
    // decode() resolves once the picture can be drawn without a hitch.
    if (typeof img.decode === "function") {
      img.decode().then(done, () => {
        if (img.complete && img.naturalWidth > 0) done();
      });
    } else {
      img.onload = done;
    }
    return () => {
      cancelled = true;
    };
  }, [sprite]);

  const animated = Boolean(sprite) && ready === sprite;

  return (
    <span
      className={`avatar-frame ${animated ? "is-animated" : ""} ${className ?? ""}`}
      role="img"
      aria-label={alt}
      style={{ width, height, ...style }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className="avatar-still"
        src={still}
        alt=""
        width={width}
        height={height}
        decoding="sync"
        fetchPriority={eager ? "high" : "auto"}
        draggable={false}
      />
      {animated ? (
        <span
          className="sprite-anim"
          aria-hidden
          style={{
            backgroundImage: `url(${sprite})`,
            backgroundSize: `${SPRITE_FRAMES * 100}% 100%`,
            animation: `sprite-play-${SPRITE_FRAMES} ${SPRITE_DURATION_S}s steps(${SPRITE_FRAMES}, jump-none) infinite`,
          }}
        />
      ) : null}
    </span>
  );
}
