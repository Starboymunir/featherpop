import { Wordshake } from "@/components/Wordshake";
import { getActiveChildProgress } from "@/lib/child-progress-actions";
import { letterPopTotal } from "@/lib/child-profile";
import { loadAllFamilies } from "@/lib/leaderboard";
import { buildLobby, getDuelViewer } from "@/lib/letter-pop-duel";

/** Challenge results this explorer has not seen yet (members only; 0 on any error). */
async function challengeNews(): Promise<number> {
  try {
    const v = await getDuelViewer();
    if (!v?.member || !v.child) return 0;
    // Nothing of mine is waiting on anyone: skip the scan of every family.
    if (!Object.values(v.store.hosted).some((d) => d.c === v.child?.id)) return 0;
    const all = await loadAllFamilies();
    return buildLobby(all, { userId: v.userId, childId: v.child.id, store: v.store }).newResults;
  } catch {
    return 0;
  }
}

export const metadata = {
  title: "Letter Pop · Side Game",
};

export const dynamic = "force-dynamic";

// Letter Pop is free to play unlimited — only Park Hunt has the free-tier
// daily limit (enforced server-side in findWordAtStationAction).
export default async function PlayPage({
  searchParams,
}: {
  searchParams: Promise<{ word?: string }>;
}) {
  const sp = await searchParams;
  const keyWord = (sp.word ?? "").toUpperCase().replace(/[^A-Z]/g, "") || undefined;
  const [progress, news] = await Promise.all([
    getActiveChildProgress().catch(() => null),
    keyWord ? 0 : challengeNews(),
  ]);
  const initialBest = progress?.letterPopBest ?? 0;
  const initialPoints = letterPopTotal(progress);

  return (
    <main className="page">
      <header className="mb-4">
        <span className="kicker">Side game</span>
        <h1 className="h-display mt-2 text-3xl md:text-4xl">
          <span className="h-gradient">Letter Pop</span>
        </h1>
        <p className="text-sm font-semibold text-[var(--ink-soft)]">
          {keyWord
            ? `Tap connected letters to spell ${keyWord} — plus any other words you spot! 2 minutes.`
            : "Tap connected letters to build words. 2 minutes — every word earns points, and points become FeatherPop."}
        </p>
      </header>
      <Wordshake keyWord={keyWord} initialBest={initialBest} initialPoints={initialPoints} challengeNews={news} />
    </main>
  );
}
