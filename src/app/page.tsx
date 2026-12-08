import { redirect } from "next/navigation";
import { HomeLobby } from "@/components/home/HomeLobby";
import { resolveActiveChild } from "@/lib/active-child-server";
import { isOwner } from "@/lib/owner";
import { homeScene } from "@/lib/home-sky";
import { currentWeekKey, daysLeftInWeek } from "@/lib/leaderboard";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  // ?sky=day shows the daytime stage instead of the dark one.
  searchParams: Promise<{ sky?: string }>;
}) {
  // The owner account runs the platform, not plays it — send it straight to
  // the control room and never make it set up a child.
  if (await isOwner()) redirect("/admin");

  const { children, activeChildId } = await resolveActiveChild();
  if (children.length === 0) redirect("/welcome");
  if (!activeChildId) redirect("/account/profiles");
  const scene = homeScene((await searchParams).sky);

  return (
    <main className={scene.sky === "night" ? "home-night" : undefined}>
      <HomeLobby scene={scene} raceDaysLeft={daysLeftInWeek(currentWeekKey())} />
    </main>
  );
}
