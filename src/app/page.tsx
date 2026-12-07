import { redirect } from "next/navigation";
import { HomeHero } from "@/components/HomeHero";
import { resolveActiveChild } from "@/lib/active-child-server";
import { isOwner } from "@/lib/owner";
import { homeScene } from "@/lib/home-sky";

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
  const scene = await homeScene((await searchParams).sky);

  return (
    <main className={`page home-page ${scene.sky === "night" ? "home-night" : ""}`}>
      <HomeHero scene={scene} />
    </main>
  );
}
