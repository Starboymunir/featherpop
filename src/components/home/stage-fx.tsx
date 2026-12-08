"use client";

// The little touches shared by the Home lobby and the sign-in stage:
// twinkling stars, feathers drifting down, and the burst of stars (with a
// chime) when the sky is tapped.
//
// Positions are fixed lists, not random, so the server and the browser draw
// the same thing. All motion is CSS and switches off for reduced motion.

import { useRef } from "react";
import { ding } from "@/lib/audio";

// [left %, top %, size px, delay s, duration s]
const TWINKLES: [number, number, number, number, number][] = [
  [8, 14, 16, 0.0, 2.6], [22, 31, 11, 0.9, 3.1], [35, 40, 13, 1.7, 2.4], [5, 30, 10, 0.4, 3.4],
  [70, 34, 16, 1.2, 2.8], [84, 26, 12, 2.1, 3.0], [93, 9, 11, 0.6, 2.5], [14, 48, 10, 1.5, 3.3],
  [88, 50, 14, 0.2, 2.7], [76, 44, 9, 2.6, 3.6], [6, 64, 11, 1.9, 2.9], [94, 68, 10, 1.0, 3.2],
  [28, 58, 9, 2.3, 3.5], [66, 56, 11, 0.7, 2.6], [50, 90, 12, 1.4, 3.0], [18, 86, 10, 2.8, 2.7],
];

// [image, left %, width px, delay s, duration s, sway px]
const FEATHERS: [string, number, number, number, number, number][] = [
  ["joy", 12, 26, 0, 13, 26], ["wind", 82, 22, 3.5, 15, -30], ["courage", 46, 20, 7, 12, 22],
  ["wisdom", 66, 24, 10, 16, -24], ["confidence", 28, 20, 5.5, 14, 30], ["falcon", 92, 18, 1.5, 17, -20],
];

// A little tune for tapping the sky.
const CHIMES = [784, 880, 988, 1175, 1319, 1568, 1319, 1175];

export function Twinkles() {
  return (
    <div className="magic-twinkles" aria-hidden>
      {TWINKLES.map(([left, top, size, delay, dur], i) => (
        <i
          key={i}
          className="magic-twinkle"
          style={{ left: `${left}%`, top: `${top}%`, width: size, height: size, animationDelay: `${delay}s`, animationDuration: `${dur}s` }}
        />
      ))}
    </div>
  );
}

export function FallingFeathers() {
  return (
    <div className="magic-feathers" aria-hidden>
      {FEATHERS.map(([img, left, width, delay, dur, sway]) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={img}
          className="magic-feather"
          src={`/media/home/feather-${img}.webp`}
          alt=""
          width={width}
          style={{ left: `${left}%`, animationDelay: `${delay}s`, animationDuration: `${dur}s`, ["--sway" as string]: `${sway}px` }}
        />
      ))}
    </div>
  );
}

/**
 * A burst of little stars where the sky was tapped. `layerRef` goes on an
 * empty element laid over the scene; `burst` goes on the scene's
 * onPointerDown. The stars are plain DOM nodes that remove themselves — no
 * re-render for something this short-lived.
 */
export function useStarBurst() {
  const layerRef = useRef<HTMLDivElement>(null);
  const count = useRef(0);

  function burst(e: React.PointerEvent<HTMLElement>) {
    const layer = layerRef.current;
    if (!layer) return;
    const box = layer.getBoundingClientRect();
    const x = e.clientX - box.left;
    const y = e.clientY - box.top;
    const stars = 7;
    for (let i = 0; i < stars; i++) {
      const angle = (Math.PI * 2 * i) / stars + count.current;
      const reach = 34 + (i % 3) * 14;
      const star = document.createElement("i");
      star.className = "magic-tap";
      star.style.left = `${x}px`;
      star.style.top = `${y}px`;
      star.style.setProperty("--dx", `${Math.cos(angle) * reach}px`);
      star.style.setProperty("--dy", `${Math.sin(angle) * reach}px`);
      star.style.setProperty("--hue", `${(i * 47 + count.current * 60) % 360}`);
      star.addEventListener("animationend", () => star.remove(), { once: true });
      layer.appendChild(star);
    }
    ding(CHIMES[count.current % CHIMES.length], 160);
    count.current += 1;
  }

  return { layerRef, burst };
}
