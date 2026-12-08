"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { FpIcon, type FpIconName } from "@/components/FpIcon";

// Renders inside a <Link>, so it can read that link's pending state and show
// a small spinner on the tapped tab while the next page loads.
function NavPending() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden
      className={`bottom-nav-pending ${pending ? "is-pending" : ""}`}
    />
  );
}

type LinkDef = {
  href: string;
  label: string;
  icon: FpIconName;
  /** The big round button in the middle. */
  featured?: boolean;
};

// Park Hunt is intentionally NOT a bottom-nav destination — it's a contextual
// flow that opens after the eagle hands the child a target word. Bottom nav
// is the always-on shortcut to the things the child reaches between sessions.
const links: LinkDef[] = [
  { href: "/", label: "Home", icon: "castle" },
  { href: "/sort", label: "Feather Match", icon: "nest" },
  { href: "/play", label: "Letter Pop", icon: "letter", featured: true },
  { href: "/progress", label: "My Progress", icon: "progress" },
  { href: "/rewards", label: "Prizes", icon: "gift" },
];

/**
 * The bar along the bottom of the screen. Five pictures; only the one you are
 * on shows its name, plus the big Letter Pop button in the middle, which
 * always does. (The Leaderboard is a button on Home and in the account menu.)
 */
export function BottomNav() {
  const pathname = usePathname();
  if (pathname?.startsWith("/sign-in") || pathname?.startsWith("/sign-up")) {
    return null;
  }
  return (
    <nav className={pathname === "/" ? "bottom-nav is-lobby" : "bottom-nav"} aria-label="Game navigation">
      {links.map((link) => {
        const isActive =
          link.href === "/"
            ? pathname === "/"
            : pathname?.startsWith(link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            className={`${isActive ? "is-active" : ""} ${
              link.featured ? "is-featured" : ""
            }`}
            aria-label={link.featured ? `Play ${link.label}` : link.label}
            aria-current={isActive ? "page" : undefined}
          >
            <span className="bottom-nav-icon">
              <FpIcon name={link.icon} size={link.featured ? 34 : 28} />
              <NavPending />
            </span>
            <span className="bottom-nav-label" aria-hidden>
              <span className="bottom-nav-name">{link.label}</span>
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
