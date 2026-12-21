import { UserProfile } from "@clerk/nextjs";
import { getMembership, isMemberActive } from "@/lib/membership";
import { isOwner } from "@/lib/owner";
import { MEMBERSHIP_PRICE_LABEL } from "@/lib/stripe";
import { ChampionsBattleWords } from "@/components/ChampionsBattleWords";
import { ManageSubscriptionButton } from "@/components/ManageSubscriptionButton";
import { ReminderSettings } from "@/components/reminders/ReminderSettings";
import { WebOnly } from "@/lib/use-android-app";
import { codeEndsAt } from "@/lib/membership-status";
import { RedeemCode } from "@/components/RedeemCode";
import { FpIcon } from "@/components/FpIcon";

export const metadata = { title: "Account" };

export default async function AccountPage() {
  const [m, owner] = await Promise.all([getMembership(), isOwner()]);
  const active = isMemberActive(m);
  // The owner runs the platform — they always see member features.
  const member = active || owner;
  const trialEnds = m.trialEnd ? new Date(m.trialEnd * 1000).toLocaleDateString() : null;
  // A paid plan, or a gift code that is still running (or both: the code's time is kept).
  const paid = m.status === "active" || m.status === "trialing";
  const codeEnd = codeEndsAt(m);
  const codeUntil = codeEnd ? new Date(codeEnd * 1000).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }) : null;

  return (
    <main className="grid gap-6 p-4 md:p-8">
      <section className="card">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="kicker">Membership</span>
            <h1 className="h-display mt-2 text-3xl">
              {active ? "Active" : "Not active"}
            </h1>
            {codeUntil && !paid ? (
              <p className="mt-2 text-[var(--ink-soft)]">
                Gift code · member until <strong>{codeUntil}</strong>
              </p>
            ) : (
              <p className="mt-2 text-[var(--ink-soft)]">
                <WebOnly>Plan: {MEMBERSHIP_PRICE_LABEL} · </WebOnly>status:{" "}
                <strong>{m.status}</strong>
                {trialEnds ? <> · trial ends {trialEnds}</> : null}
                {codeUntil ? <> · gift code time kept until {codeUntil}</> : null}
              </p>
            )}
            {member ? (
              <div className="mt-4 flex flex-wrap gap-2">
                <a href="/print/park-hunt-qrs" className="btn btn-gold btn-sm">
                  <FpIcon name="printer" size={20} /> Print Park Hunt QR codes
                </a>
                <a href="/print" className="btn btn-ghost btn-sm">
                  Printable quest pack
                </a>
                {paid ? (
                  <WebOnly>
                    <ManageSubscriptionButton />
                  </WebOnly>
                ) : null}
              </div>
            ) : (
              <WebOnly>
                <a href="/membership" className="btn btn-gold btn-sm mt-4">
                  See plans
                </a>
              </WebOnly>
            )}
          </div>
          <ChampionsBattleWords member={member} />
        </div>
      </section>

      {/* Not for the owner, nor for a family already on a paid plan (a code would be wasted). */}
      {!owner && !paid ? (
        <section className="card">
          <RedeemCode />
        </section>
      ) : null}

      <ReminderSettings />

      <section className="grid place-items-center">
        <UserProfile routing="hash" />
      </section>
    </main>
  );
}
