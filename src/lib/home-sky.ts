// What the landing stage looks like for this visitor. It is always the dark
// star stage, to match the client's website (black, deep purple, gold, hot
// pink). The rainbow daytime stage still exists and can be seen with ?sky=day.
// The greeting follows the visitor's own clock.

import "server-only";
import { headers } from "next/headers";
import type { FeatherPopPose } from "@/components/MsFeatherPopAvatar";

export type HomeSky = "day" | "night";

export interface HomeScene {
  sky: HomeSky;
  greeting: string;
  pose: FeatherPopPose;
}

/** The hour (0–23) it is where the visitor is. Falls back to US Eastern. */
async function visitorHour(): Promise<number> {
  let tz: string | null = null;
  try {
    tz = (await headers()).get("x-vercel-ip-timezone");
  } catch {
    /* not in a request scope */
  }
  for (const zone of [tz, "America/New_York"]) {
    if (!zone) continue;
    try {
      const h = new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "2-digit", hourCycle: "h23" }).format(new Date());
      return Number(h) % 24;
    } catch {
      /* unknown zone string from the header — try the fallback */
    }
  }
  return new Date().getHours();
}

/** `preview` = "day" shows the daytime stage instead, e.g. /?sky=day. */
export async function homeScene(preview?: string): Promise<HomeScene> {
  const hour = await visitorHour();
  const sky: HomeSky = preview === "day" ? "day" : "night";
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Hey there" : "Good evening";
  // She waves. (Her cheer is kept for when a child taps her: its jump reaches
  // up into the title.)
  const pose: FeatherPopPose = "wave";
  return { sky, greeting, pose };
}
