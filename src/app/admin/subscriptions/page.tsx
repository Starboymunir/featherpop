import Link from "next/link";
import { CreditCard, Lock } from "lucide-react";
import { isOwner } from "@/lib/owner";
import { loadSubscribers } from "@/lib/admin-subscriptions";
import { INACTIVE_DAYS, lastActiveText, nowMs } from "@/lib/admin-activity";
import { AdminSubscriptionPanel } from "@/components/admin/AdminSubscriptionPanel";
import { PORTAL_LOGIN_URL } from "@/lib/stripe-portal";

export const metadata = { title: "Subscriptions" };
export const dynamic = "force-dynamic";

/**
 * Owner page: every paying family, inactive ones first, with one-click
 * "Email them" (pre-written note + self-serve cancel link) and
 * "Cancel subscription" on each row.
 */
export default async function AdminSubscriptionsPage() {
  if (!(await isOwner())) {
    return (
      <main className="page">
        <section className="card mx-auto max-w-md text-center">
          <Lock aria-hidden className="mx-auto h-6 w-6" />
          <span className="kicker mt-3">Owners only</span>
          <h1 className="h-display mt-2 text-3xl">Subscriptions</h1>
          <Link href="/" className="btn btn-gold mt-5">Back home</Link>
        </section>
      </main>
    );
  }

  const now = nowMs();
  const subs = await loadSubscribers(now);
  const current = subs.filter((s) => s.active && !s.cancelAtPeriodEnd);
  const idle = current.filter((s) => s.idleDays === null || s.idleDays >= INACTIVE_DAYS);
  const ended = subs.filter((s) => !s.active || s.cancelAtPeriodEnd);

  return (
    <main className="page admin-page">
      <header className="mb-6">
        <Link href="/admin" className="btn btn-ghost btn-sm">← Back to admin</Link>
        <span className="kicker mt-4">
          <CreditCard aria-hidden className="h-4 w-4" />
          Owner · Subscriptions
        </span>
        <h1 className="h-display mt-2 text-3xl">
          <span className="h-gradient">Subscriptions</span>
        </h1>
        <p className="mt-2 text-[var(--ink-soft)]">
          <strong>{current.length}</strong> paying ·{" "}
          <strong className="text-[#b45309]">{idle.length}</strong> haven&apos;t used the app in{" "}
          {INACTIVE_DAYS}+ days · <strong>{ended.length}</strong> cancelled / ended.
          Inactive families are listed first. <strong>Email them</strong> opens a
          friendly, ready-to-send note with a self-serve cancel link;{" "}
          <strong>Cancel subscription</strong> stops all future charges (they keep
          access until the end of the month they paid for). Refunds are done in
          the Stripe dashboard.
        </p>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">
          Self-serve cancel link you can share with anyone:{" "}
          <a className="underline break-all" href={PORTAL_LOGIN_URL} target="_blank" rel="noreferrer">
            {PORTAL_LOGIN_URL}
          </a>
        </p>
      </header>

      {subs.length === 0 ? (
        <p className="text-[var(--ink-soft)]">No Stripe subscribers yet.</p>
      ) : (
        <div className="grid gap-3">
          {subs.map((s) => {
            const isIdle = s.active && !s.cancelAtPeriodEnd && (s.idleDays === null || s.idleDays >= INACTIVE_DAYS);
            return (
              <section key={s.userId} className="card admin-sub-card">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="min-w-0">
                    <strong className="h-display text-xl">{s.name}</strong>
                    {isIdle ? <em className="admin-badge is-idle">💤 inactive</em> : null}
                    <p className="text-sm text-[var(--ink-soft)] break-all">{s.email}</p>
                    <p className="text-sm text-[var(--ink-soft)]">
                      {s.kids.length ? `Kids: ${s.kids.join(", ")}` : "No child profiles set up"} ·{" "}
                      {s.wordsFound} words read · active {lastActiveText(s.idleDays)}
                    </p>
                  </div>
                </div>
                {s.active ? (
                  <AdminSubscriptionPanel
                    userId={s.userId}
                    name={s.name}
                    email={s.email}
                    status={s.status}
                    lastActiveLabel={lastActiveText(s.idleDays)}
                    cancelAtPeriodEnd={s.cancelAtPeriodEnd}
                    currentPeriodEnd={s.currentPeriodEnd}
                  />
                ) : (
                  <p className="mt-2 text-sm">Status: <strong>{s.status}</strong> — no longer billed.</p>
                )}
              </section>
            );
          })}
        </div>
      )}
    </main>
  );
}
