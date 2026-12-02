import { FeatherPileGame } from "@/components/pile/FeatherPileGame";

export const dynamic = "force-dynamic";
export const metadata = { title: "Feather Pile" };

// Feather Pile — the level-based upgrade of Feather Match. PROTOTYPE: this
// page is deliberately not linked from the nav or Home; it is reached by URL
// (/sort/pile) so the owner can try it before it replaces anything.
export default function FeatherPilePage() {
  return (
    <main className="page sort-page">
      <FeatherPileGame />
    </main>
  );
}
