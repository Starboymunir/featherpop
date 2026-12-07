"use client";

import { AnimatedAvatar } from "@/components/AnimatedAvatar";

export type FeatherPopPose =
  | "idle"
  | "wave"
  | "cheer"
  | "think"
  | "hint"
  | "oops"
  | "wow";

/**
 * Ms. Feather Pop. Every pose has two files in /public/media/avatars:
 *   feather-pop-<pose>.still.webp   ← her picture, shown from the first paint
 *   feather-pop-<pose>.sprite.webp  ← the animation, which takes over once loaded
 * (Both are made from feather-pop-<pose>.sprite.png.)
 */
export function MsFeatherPopAvatar({
  pose = "idle",
  size = 180,
  eager = false,
}: {
  pose?: FeatherPopPose;
  size?: number;
  /** Fetch her picture ahead of other images (when she is the first thing on a page). */
  eager?: boolean;
}) {
  const base = `/media/avatars/feather-pop-${pose}`;
  return (
    <AnimatedAvatar
      still={`${base}.still.webp`}
      sprite={`${base}.sprite.webp`}
      width={size}
      height={size}
      alt="Ms. Feather Pop"
      className={`fp-avatar-wrap fp-pose-${pose}`}
      eager={eager}
    />
  );
}
