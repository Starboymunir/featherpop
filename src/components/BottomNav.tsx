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
  // When true, the label renders as a small 'Play' kicker on top of the
  // game name (per client: kids don't realize the nav items are games).
  prefix?: "Play";
  icon: FpIconName;
  featured?: boolean;
};

// Park Hunt is intentionally NOT a bottom-nav destination — it's a contextual
// flow that opens after the eagle hands the child a target word. Bottom nav
// is the always-on shortcut to the things the child reaches between sessions.
const links: LinkDef[] = [
  { href: "/", label: "Home", icon: "castle" },
  { href: "/sort", label: "Feather Match", icon: "nest", prefix: "Play" },
  { href: "/play", label: "Letter Pop", icon: "letter", prefix: "Play", featured: true },
  { href: "/progress", label: "My Progress", icon: "progress" },
  { href: "/rewards", label: "Prizes", icon: "gift" },
];

// The Leaderboard rides on top of the bar as a small tab, so the five slots
// keep their places and sizes (a sixth slot squeezed every label and pushed
// the big Letter Pop button off-centre). It shows on the browsing pages only,
// never over a game, where it could sit on top of the controls.
const TAB_PAGES = ["/progress", "/rewards", "/feathers", "/wallet", "/leaderboard"];

export function BottomNav() {
  const pathname = usePathname();
  if (pathname?.startsWith("/sign-in") || pathname?.startsWith("/sign-up")) {
    return null;
  }
  // (Not on Home: the lobby has the Leaderboard as one of its side buttons.)
  const showTab = TAB_PAGES.some((p) => pathname?.startsWith(p));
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
          >
            <span className="bottom-nav-icon">
              <FpIcon name={link.icon} size={link.featured ? 30 : 26} />
              <NavPending />
            </span>
            <span className="bottom-nav-label">
              {link.prefix ? (
                <small className="bottom-nav-prefix">{link.prefix}</small>
              ) : null}
              <span className="bottom-nav-name">{link.label}</span>
            </span>
          </Link>
        );
      })}
      {showTab ? (
        <Link
          href="/leaderboard"
          className={`bottom-nav-tab ${pathname?.startsWith("/leaderboard") ? "is-active" : ""}`}
        >
          <span className="bottom-nav-icon">
            <FpIcon name="trophy" size={20} />
            <NavPending />
          </span>
          <span className="bottom-nav-name">Leaderboard</span>
        </Link>
      ) : null}
    </nav>
  );
}
