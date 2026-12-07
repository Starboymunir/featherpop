import { SignUp } from "@clerk/nextjs";
import { Feather, Sparkles, Wand2 } from "lucide-react";
import { MagicStage } from "@/components/home/MagicStage";
import { homeScene } from "@/lib/home-sky";

export const metadata = { title: "Create account" };

export default async function SignUpPage({
  searchParams,
}: {
  // ?sky=day shows the daytime stage instead of the dark one.
  searchParams: Promise<{ sky?: string }>;
}) {
  const scene = await homeScene((await searchParams).sky);
  return (
    <main className={`auth-page auth-split ${scene.sky === "night" ? "auth-night" : ""}`}>
      <aside className="auth-art">
        <MagicStage sky={scene.sky} pose={scene.pose} title="Join the flock" subtitle="Feather Adventures" banner />
        <p className="auth-art-tagline">
          Grown-ups in 30 seconds. Then add a child profile, scan a QR, and
          watch the first feather flutter in.
        </p>
        <ul className="auth-perks">
          <li><Wand2 aria-hidden className="h-4 w-4" /> 24 random missions, growing</li>
          <li><Feather aria-hidden className="h-4 w-4" /> 6 magical feather types</li>
          <li><Sparkles aria-hidden className="h-4 w-4" /> Real-world prizes to unlock</li>
        </ul>
      </aside>
      <div className="auth-form-wrap">
        <SignUp
          appearance={{
            variables: {
              colorPrimary: "#b13bff",
              borderRadius: "14px",
              fontFamily: "var(--font-fredoka)",
            },
            elements: {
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
          signInUrl="/sign-in"
          forceRedirectUrl="/welcome"
        />
      </div>
    </main>
  );
}
