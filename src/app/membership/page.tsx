import Link from "next/link";
import {
  BookOpen,
  Crown,
  Egg,
  Feather,
  Lock,
  MapPin,
  QrCode,
  Sparkles,
} from "lucide-react";
import { CheckoutButton } from "@/components/CheckoutButton";
import { AppOnly, WebOnly } from "@/lib/use-android-app";
import { ChampionWordsBadge } from "@/components/ChampionWordsBadge";
import { FpIcon } from "@/components/FpIcon";
import { MailingListForm } from "@/components/MailingListForm";
import { MEMBERSHIP_PRICE_LABEL, PREMIUM_PRICE_LABEL } from "@/lib/stripe";
import { STATION_THEMES } from "@/lib/park-hunt";
import { getMembership, isMemberActive } from "@/lib/membership";
import { codeEndsAt } from "@/lib/membership-status";
import { RedeemCode } from "@/components/RedeemCode";

export const metadata = { title: "Adventure Membership" };

const UNLOCKS = [
  { icon: MapPin,   label: "Unlimited Park Hunt Adventures", color: "linear-gradient(135deg, #a76bff, #6a2dff)" },
  { icon: QrCode,   label: "8 Printable Adventure Stations", color: "linear-gradient(135deg, #34e3a4, #1ea672)" },
  { icon: BookOpen, label: "Daily Word Hunts",               color: "linear-gradient(135deg, #ff9a3a, #ff6b3a)" },
  { icon: Feather,  label: "Feather Rewards",                color: "linear-gradient(135deg, #ff7ab8, #ff2d8e)" },
  { icon: Egg,      label: "Egg Hatching",                   color: "linear-gradient(135deg, #b13bff, #6a2dff)" },
  { icon: Crown,    label: "Golden Feather Challenge",       color: "linear-gradient(135deg, #ffd14a, #f0a900)" },
];

export default async function MembershipPage() {
  const m = await getMembership();
  // Members see this same page with the member variant below (crown status +
  // print banner instead of the checkout CTA) — and the Champions Battle
  // Words ring in the hero. Don't redirect them away from it.
  const active = isMemberActive(m);
  const paid = m.status === "active" || m.status === "trialing";
  const codeEnd = codeEndsAt(m);
  const codeUntil = codeEnd ? new Date(codeEnd * 1000).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }) : null;

  return (
    <main className="page membership-page-wrap">
      <div className="membership-page">
        <header className="membership-header">
          <Link href="/" className="prizes-back" aria-label="Back">
            <span aria-hidden>←</span>
          </Link>
          <h1 className="membership-header-title">Adventure Membership</h1>
          <span className="membership-header-icon" aria-hidden>
            <FpIcon name="feather" size="1em" />
          </span>
        </header>

        <section className="membership-hero">
          <div className="membership-hero-body">
            <h2 className="membership-hero-title">
              <span className="h-gradient">Ms.</span>
              <br />
              <span className="membership-hero-brand">Featherpop</span>
            </h2>
            <p className="membership-hero-sub">Adventure Membership</p>
            <p className="membership-hero-msg">
              Turn any park, backyard, or party into a{" "}
              <strong>Ms. Featherpop Adventure!</strong>
            </p>
          </div>
          <div className="membership-hero-art" aria-hidden>
            <span className="membership-hero-bird">
              <FpIcon name="babyEagle" size="1em" />
            </span>
            <span className="membership-hero-butterfly">
              <FpIcon name="babyButterfly" size="1em" />
            </span>
            <span className="membership-hero-flowers">
              <FpIcon name="flower" size="1em" />
            </span>
            <ChampionWordsBadge />
          </div>
        </section>

        <section className="membership-stations">
          <p className="membership-stations-title">Adventure Station Names</p>
          <div className="membership-station-list">
            {STATION_THEMES.map((station) => (
              <span
                key={station.label}
                className="membership-station-pill"
                style={{ background: station.color }}
              >
                {station.label}
              </span>
            ))}
          </div>
        </section>

        <section className="membership-qr-preview">
          <div className="membership-qr-preview-card">
            <QrCode aria-hidden className="h-6 w-6" />
            <div>
              <strong>QR codes for the game</strong>
              <p>Subscribers get printable QR stations to turn any space into a Park Hunt.</p>
            </div>
          </div>
        </section>

        {!active ? (
          <WebOnly>
            <div className="membership-price">
              <span>$9.99</span>
              <small>/month</small>
            </div>
          </WebOnly>
        ) : null}

        <section className="membership-unlocks">
          <p className="membership-unlocks-title">Unlock:</p>
          <div className="membership-unlocks-grid">
            {UNLOCKS.map((u, i) => {
              const Icon = u.icon;
              return (
                <article key={i} className="membership-unlock">
                  <div className="membership-unlock-icon" style={{ background: u.color }}>
                    <Icon aria-hidden className="h-6 w-6" />
                  </div>
                  <span>{u.label}</span>
                </article>
              );
            })}
          </div>
        </section>

        {active ? (
          <div className="membership-active-wrap">
            <p className="membership-active" role="status">
              <Crown aria-hidden className="h-5 w-5" />
              {codeUntil && !paid ? (
                <>You&apos;re a member until {codeUntil}, with your gift code.</>
              ) : (
                <>
                  You&apos;re a member — thank you!
                  <WebOnly>
                    {" "}
                    <Link href="/account">Manage subscription</Link>.
                  </WebOnly>
                </>
              )}
            </p>
            <div className="membership-qr-banner">
              <QrCode aria-hidden className="h-8 w-8" />
              <div>
                <strong>Print your Adventure Stations</strong>
                <p>Print and set up the QR code stations for your Park Hunt adventure.</p>
              </div>
              <Link href="/print/park-hunt-qrs" className="btn btn-gold btn-pulse">
                Print QR Codes
              </Link>
            </div>
          </div>
        ) : (
          <div className="membership-cta-wrap">
            <WebOnly>
              <CheckoutButton priceLabel={MEMBERSHIP_PRICE_LABEL} />
            </WebOnly>
            <AppOnly>
              <p className="membership-fine-print">
                Already a member? Sign in with your member account to unlock
                everything.
              </p>
            </AppOnly>
            <p className="membership-fine-print">
              <Lock aria-hidden className="h-3.5 w-3.5" />
              Includes printable stations, rewards, certificates, and future updates.
            </p>
          </div>
        )}

        {/* A gift code: for a family not on a paid plan (it also adds time to a code that is running). */}
        {!paid ? (
          <section className="membership-redeem">
            <RedeemCode />
          </section>
        ) : null}

        {/* Coming Soon — VIP Interest List */}
        <section className="membership-coming-soon">
          <span className="kicker">
            <Sparkles aria-hidden className="h-4 w-4" />
            Coming Soon · Premium
            <WebOnly> {PREMIUM_PRICE_LABEL}</WebOnly>
          </span>
          <h3>Join the VIP Interest List</h3>
          <ul>
            <li><FpIcon name="mic" size="1.25em" /> Meet &amp; greet Miss Feather Pop</li>
            <li><FpIcon name="camera" size="1.25em" /> Photos with Miss Feather Pop</li>
            <li><FpIcon name="party" size="1.25em" /> Live experiences</li>
            <li><FpIcon name="gift" size="1.25em" /> Real prizes</li>
            <li><FpIcon name="star" size="1.25em" /> Special events</li>
          </ul>
          <p className="membership-coming-soon-tag">
            No payment required now — join our mailing list and we&apos;ll
            email you when Premium launches.
          </p>
          <MailingListForm />
        </section>
      </div>
    </main>
  );
}
