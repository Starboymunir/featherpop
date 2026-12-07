import { SignIn } from "@clerk/nextjs";
import { Feather, Heart, Sparkles } from "lucide-react";
import { MagicStage } from "@/components/home/MagicStage";
import { homeScene } from "@/lib/home-sky";

export const metadata = { title: "Sign in" };

export default async function SignInPage({
  searchParams,
}: {
  // ?sky=day shows the daytime stage instead of the dark one.
  searchParams: Promise<{ sky?: string }>;
}) {
  const scene = await homeScene((await searchParams).sky);
  return (
    <main className={`auth-page auth-split ${scene.sky === "night" ? "auth-night" : ""}`}>
      <aside className="auth-art">
        <MagicStage sky={scene.sky} pose={scene.pose} title="Welcome back," subtitle="friend!" banner />
        <p className="auth-art-tagline">
          Your flock has been waiting. Pick up right where you left off.
        </p>
        <ul className="auth-perks">
          <li><Feather aria-hidden className="h-4 w-4" /> Magical feathers, kept safe</li>
          <li><Heart aria-hidden className="h-4 w-4" /> Multiple kids, one account</li>
          <li><Sparkles aria-hidden className="h-4 w-4" /> Streaks across devices</li>
        </ul>
      </aside>
      <div className="auth-form-wrap">
        <SignIn
          appearance={{
            variables: {
              colorPrimary: "#b13bff",
              borderRadius: "14px",
              fontFamily: "var(--font-fredoka)",
            },
            elements: {
              // Force the Clerk widget to fit the parent — its built-in
              // min-width was overflowing narrow phone viewports and
              // dragging the card off the right edge of the screen.
              rootBox: { width: "100%", maxWidth: "100%" },
              card: {
                width: "100%",
                maxWidth: "100%",
                margin: 0,
                boxSizing: "border-box",
              },
              form: { width: "100%" },
            },
          }}
          signUpUrl="/sign-up"
        />
      </div>
    </main>
  );
}
