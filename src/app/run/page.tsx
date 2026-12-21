import { RunnerGame } from "@/components/runner/RunnerGame";

export const metadata = { title: "Feather Run" };

// Feather Run — the 3D story runner. PROTOTYPE (first playable slice): this
// page is deliberately not linked from the nav or Home; it is reached by URL
// (/run) so the owner can try it. Nothing is saved to a child's account yet.
// Switches for looking at it: ?fps=1 shows a frame counter, ?auto=1 lets it
// play itself, ?theme=night or ?theme=day shows the first world (the sky road).
export default function RunPage() {
  return <RunnerGame />;
}
