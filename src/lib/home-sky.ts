// Which stage the landing screens show. It is the dark star stage, to match
// the client's website (black, deep purple, gold, hot pink). The rainbow
// daytime stage still exists and can be seen with ?sky=day.

import type { FeatherPopPose } from "@/components/MsFeatherPopAvatar";

export type HomeSky = "day" | "night";

export interface HomeScene {
  sky: HomeSky;
  /** She waves. (Her cheer is kept for when a child taps her.) */
  pose: FeatherPopPose;
}

/** `preview` = "day" shows the daytime stage instead, e.g. /?sky=day. */
export function homeScene(preview?: string): HomeScene {
  return { sky: preview === "day" ? "day" : "night", pose: "wave" };
}
