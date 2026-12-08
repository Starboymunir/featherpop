"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Home, Sparkles } from "lucide-react";
import { spinWheelAction, type SpinPrize } from "@/lib/child-progress-actions";
import { childCheer, fanfare, pop, wordReveal } from "@/lib/audio";
import { useActiveChild } from "@/lib/use-active-child";
import { WORDS_TO_HATCH } from "@/lib/child-profile";
import { Confetti } from "@/components/Confetti";
import { FpIcon, type FpIconName } from "@/components/FpIcon";

/** The picture for each prize on the wheel. */
const PRIZE_ICON: Record<string, FpIconName> = {
  "feathers-5": "feather",
  "feathers-10": "sparkle",
  "feathers-20": "star",
  "coloring-page": "palette",
  puzzle: "puzzle",
  "character-card": "letter",
  mystery: "gift",
};
const prizeIcon = (id: string): FpIconName => PRIZE_ICON[id] ?? "gift";

interface PrizeMeta {
  id: SpinPrize;
  label: string;
  emoji: string;
}

const SLICE_COLORS = [
  "#ff7ab8",
  "#ffd14a",
  "#4cc4ff",
  "#a76bff",
  "#34e3a4",
  "#ff9a3a",
  "#b13bff",
];

export function SpinWheelClient({ prizes }: { prizes: PrizeMeta[] }) {
  const { progress } = useActiveChild();
  const freeSpins = progress.freeSpins ?? 0;
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [result, setResult] = useState<PrizeMeta | null>(null);
  const [claimAt, setClaimAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confettiKey, setConfettiKey] = useState(0);

  const slices = useMemo(() => prizes, [prizes]);
  const sliceAngle = 360 / Math.max(slices.length, 1);

  async function spin() {
    if (spinning || freeSpins <= 0) return;
    setError(null);
    setResult(null);
    setSpinning(true);
    pop();

    // Hit the server first so the result is server-decided (not
    // client-chosen). We then animate the wheel TO that slice.
    const res = await spinWheelAction();
    if (!res.ok) {
      setError(res.reason);
      setSpinning(false);
      return;
    }

    // Compute the final rotation so the chosen prize lands at the top.
    // The pointer is at 12 o'clock (angle 0); we want the center of
    // the chosen slice to align there. Add several full turns for
    // visual spin.
    const idx = slices.findIndex((p) => p.id === res.prize.id);
    const target = idx >= 0 ? idx : 0;
    const sliceCenter = target * sliceAngle + sliceAngle / 2;
    const spins = 6; // full turns before stopping
    const finalRotation = spins * 360 - sliceCenter;
    setRotation(finalRotation);

    // Reveal after the CSS transition completes (3.5s).
    window.setTimeout(() => {
      setResult({ id: res.prize.id, label: res.prize.label, emoji: res.prize.emoji });
      setClaimAt(res.claimAt);
      setConfettiKey((k) => k + 1);
      wordReveal();
      window.setTimeout(() => fanfare(), 400);
      window.setTimeout(() => childCheer(), 1000);
      setSpinning(false);
    }, 3600);
  }

  return (
    <div className="spin-shell">
      <Confetti trigger={confettiKey} pieces={70} />

      <header className="spin-header">
        <span className="kicker">
          <Sparkles aria-hidden className="h-4 w-4" />
          Spin Wheel
        </span>
        <h1 className="h-display text-3xl">
          <span className="h-gradient">
            {freeSpins > 0
              ? `You have ${freeSpins} ${freeSpins === 1 ? "spin" : "spins"}`
              : "No spins left"}
          </span>
        </h1>
        <p className="text-[var(--ink-soft)]">
          Earn a free spin every time an egg hatches ({WORDS_TO_HATCH} words read).
        </p>
      </header>

      <div className="spin-stage">
        <div className="spin-pointer" aria-hidden>▼</div>
        <div className="spin-outer-ring" aria-hidden />
        <svg
          viewBox="0 0 400 400"
          className={`spin-wheel ${spinning ? "is-spinning" : ""}`}
          style={{
            transform: `rotate(${rotation}deg)`,
          }}
          aria-label="Spin wheel"
        >
          {slices.map((p, i) => {
            const start = i * sliceAngle;
            const end = (i + 1) * sliceAngle;
            const fill = SLICE_COLORS[i % SLICE_COLORS.length];
            const cx = 200,
              cy = 200,
              r = 180;
            const startRad = ((start - 90) * Math.PI) / 180;
            const endRad = ((end - 90) * Math.PI) / 180;
            const x1 = cx + r * Math.cos(startRad);
            const y1 = cy + r * Math.sin(startRad);
            const x2 = cx + r * Math.cos(endRad);
            const y2 = cy + r * Math.sin(endRad);
            const largeArc = sliceAngle > 180 ? 1 : 0;
            const path = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
            const midRad = ((start + sliceAngle / 2 - 90) * Math.PI) / 180;
            const lx = cx + r * 0.62 * Math.cos(midRad);
            const ly = cy + r * 0.62 * Math.sin(midRad);
            return (
              <g key={p.id}>
                <path d={path} fill={fill} stroke="#ffffff" strokeWidth="3" />
                <g
                  transform={`translate(${lx} ${ly}) rotate(${start + sliceAngle / 2})`}
                >
                  <g transform="translate(-19 -19)" style={{ filter: "drop-shadow(0 1px 0 rgba(0,0,0,0.35))" }}>
                    <FpIcon name={prizeIcon(p.id)} size={38} />
                  </g>
                </g>
              </g>
            );
          })}
          {/* Outer rim ring */}
          <circle cx="200" cy="200" r="180" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="6" />
          {/* Tooth markers around the rim */}
          {Array.from({ length: 24 }).map((_, i) => {
            const a = (i * 15 - 90) * (Math.PI / 180);
            const x1t = 200 + 174 * Math.cos(a);
            const y1t = 200 + 174 * Math.sin(a);
            const x2t = 200 + 186 * Math.cos(a);
            const y2t = 200 + 186 * Math.sin(a);
            return <line key={i} x1={x1t} y1={y1t} x2={x2t} y2={y2t} stroke="rgba(255,255,255,0.7)" strokeWidth="3" strokeLinecap="round" />;
          })}
          {/* Hub — gold gradient */}
          <defs>
            <radialGradient id="hub-grad" cx="40%" cy="35%">
              <stop offset="0%" stopColor="#ffe87a" />
              <stop offset="60%" stopColor="#ffd14a" />
              <stop offset="100%" stopColor="#d4850a" />
            </radialGradient>
          </defs>
          <circle cx="200" cy="200" r="38" fill="url(#hub-grad)" stroke="#fff" strokeWidth="5" />
          <circle cx="200" cy="200" r="32" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" />
          <text
            x="200"
            y="207"
            textAnchor="middle"
            fontSize="19"
            fontWeight={900}
            fill="#7a3800"
            letterSpacing="1"
          >
            SPIN
          </text>
        </svg>
      </div>

      <div className="spin-actions">
        <button
          type="button"
          onClick={spin}
          disabled={spinning || freeSpins <= 0}
          className="btn btn-gold btn-lg btn-pulse"
        >
          {spinning ? "Spinning…" : freeSpins > 0 ? "Spin!" : "Hatch an egg for a spin"}
        </button>
        <Link href="/rewards" className="btn btn-ghost">
          <Home aria-hidden className="h-5 w-5" />
          Back to Prizes
        </Link>
      </div>

      {error ? <p className="spin-error">{error}</p> : null}

      {result ? (
        <div className="spin-result" role="status">
          <p className="kicker">You won!</p>
          <h2 className="h-display text-3xl">
            <span style={{ marginRight: "0.5rem" }}>
              <FpIcon name={prizeIcon(result.id)} size="1em" />
            </span>
            <span className="h-gradient">{result.label}</span>
          </h2>
          <p className="text-[var(--ink-soft)]">
            {result.id.startsWith("feathers-")
              ? "Added to your FeatherPop wallet."
              : "It's yours — tap below to open it!"}
          </p>
          {claimAt ? (
            <Link
              href={`/prize/${claimAt}`}
              className="btn btn-gold btn-lg btn-pulse mt-3"
            >
              <Sparkles aria-hidden className="h-5 w-5" />
              See my prize
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
