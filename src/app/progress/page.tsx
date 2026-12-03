import { Suspense } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { ProgressClient } from "@/components/ProgressClient";
import { TestSeedWords } from "@/components/TestSeedWords";

export const metadata = { title: "My Progress" };
export const dynamic = "force-dynamic";

export default function ProgressPage() {
  return (
    <main className="page progress-page-wrap">
      <Suspense fallback={null}>
        <TestSeedWords />
      </Suspense>
      <Link href="/leaderboard" className="lb-shortcut">
        <span aria-hidden>🏆</span>
        <span>
          Leaderboard
          <small>See who&apos;s on top this week</small>
        </span>
        <ChevronRight aria-hidden className="h-5 w-5" />
      </Link>
      <ProgressClient />
    </main>
  );
}
