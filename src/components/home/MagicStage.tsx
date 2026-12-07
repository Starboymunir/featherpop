"use client";

// Ms. Feather Pop on her stage in the sky: the top of Home, and the welcome
// on the sign-in and sign-up pages (there as a slim banner on phones, so the
// form stays on screen). By day it is the
// rainbow stage, in the evening the star stage. Everything on it moves a
// little — twinkles, light, falling feathers — and the sky answers when a
// child taps it (a burst of stars and a chime).
//
// All motion is CSS (transform/opacity only) and switches off for people who
// ask for reduced motion. Positions are fixed lists, not random, so the
// server and the browser draw the same thing.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { preload } from "react-dom";
import { MsFeatherPopAvatar } from "@/components/MsFeatherPopAvatar";
import type { FeatherPopPose } from "@/components/MsFeatherPopAvatar";
import { childGiggle, ding } from "@/lib/audio";

type Sky = "day" | "night";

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

export function MagicStage({
  sky,
  pose,
  title,
  subtitle,
  kicker,
  banner = false,
}: {
  sky: Sky;
  pose: FeatherPopPose;
  /** The big line and the smaller gold line under it. */
  title: string;
  subtitle?: string;
  /** Small pill above the title (Home's greeting). */
  kicker?: ReactNode;
  /** On phones: a wide, short strip with the words beside her instead of above. */
  banner?: boolean;
}) {
  // The scene is a CSS background, which browsers find late. Ask for it up
  // front so it arrives together with her.
  preload(`/media/home/stage-${sky}.webp`, { as: "image", fetchPriority: "high" });

  const tapsRef = useRef<HTMLDivElement>(null);
  const chimeRef = useRef(0);
  const [cheering, setCheering] = useState(false);

  // Fetch her cheer ahead of time, so tapping her answers at once.
  useEffect(() => {
    for (const file of ["still", "sprite"]) {
      const img = new window.Image();
      img.src = `/media/avatars/feather-pop-cheer.${file}.webp`;
    }
  }, []);

  // A burst of little stars where the sky was tapped. Plain DOM nodes that
  // remove themselves — no re-render for something this short-lived.
  function burst(e: React.PointerEvent<HTMLDivElement>) {
    const layer = tapsRef.current;
    if (!layer) return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - box.left;
    const y = e.clientY - box.top;
    const count = 7;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + chimeRef.current;
      const reach = 34 + (i % 3) * 14;
      const star = document.createElement("i");
      star.className = "magic-tap";
      star.style.left = `${x}px`;
      star.style.top = `${y}px`;
      star.style.setProperty("--dx", `${Math.cos(angle) * reach}px`);
      star.style.setProperty("--dy", `${Math.sin(angle) * reach}px`);
      star.style.setProperty("--hue", `${(i * 47 + chimeRef.current * 60) % 360}`);
      star.addEventListener("animationend", () => star.remove(), { once: true });
      layer.appendChild(star);
    }
    ding(CHIMES[chimeRef.current % CHIMES.length], 160);
    chimeRef.current += 1;
  }

  function tapHero(e: React.PointerEvent<HTMLButtonElement>) {
    e.stopPropagation();
    if (cheering) return;
    setCheering(true);
    childGiggle();
    window.setTimeout(() => setCheering(false), 1900);
  }

  return (
    <div className={`magic-stage is-${sky} ${banner ? "is-banner" : ""}`} onPointerDown={burst}>
      {/* Light: sun rays by day, the moon's glow and shooting stars at night. */}
      {sky === "day" ? (
        <span className="magic-rays" aria-hidden />
      ) : (
        <>
          <span className="magic-moon" aria-hidden />
          <span className="magic-shoot magic-shoot-1" aria-hidden />
          <span className="magic-shoot magic-shoot-2" aria-hidden />
        </>
      )}

      <div className="magic-twinkles" aria-hidden>
        {TWINKLES.map(([left, top, size, delay, dur], i) => (
          <i
            key={i}
            className="magic-twinkle"
            style={{
              left: `${left}%`,
              top: `${top}%`,
              width: size,
              height: size,
              animationDelay: `${delay}s`,
              animationDuration: `${dur}s`,
            }}
          />
        ))}
      </div>

      <div className="magic-feathers" aria-hidden>
        {FEATHERS.map(([img, left, width, delay, dur, sway]) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={img}
            className="magic-feather"
            src={`/media/home/feather-${img}.webp`}
            alt=""
            width={width}
            style={{
              left: `${left}%`,
              animationDelay: `${delay}s`,
              animationDuration: `${dur}s`,
              ["--sway" as string]: `${sway}px`,
            }}
          />
        ))}
      </div>

      <div className="magic-title-wrap">
        {kicker ? <span className="kicker magic-kicker">{kicker}</span> : null}
        <h1 className="magic-title">
          <span className="magic-title-main" data-text={title}>
            {title}
          </span>
          {subtitle ? (
            <span className={`magic-title-sub ${subtitle.length > 12 ? "is-long" : ""}`} data-text={subtitle}>
              {subtitle}
            </span>
          ) : null}
        </h1>
      </div>

      {/* Her glow, the ring of stars around her, and her shadow on the stage. */}
      <span className="magic-aura" aria-hidden />
      <span className="magic-orbit" aria-hidden>
        <i />
        <i />
        <i />
        <i />
        <i />
      </span>
      <span className="magic-shadow" aria-hidden />
      <button
        type="button"
        className={`magic-hero ${cheering ? "is-cheering" : ""}`}
        onPointerDown={tapHero}
        aria-label="Say hi to Ms. Feather Pop"
      >
        <span className="magic-hero-art">
          <MsFeatherPopAvatar pose={cheering ? "cheer" : pose} size={164} eager />
        </span>
      </button>

      <div className="magic-taps" ref={tapsRef} aria-hidden />
    </div>
  );
}
