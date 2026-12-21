import Link from "next/link";
import { isOwner } from "@/lib/owner";
import { GIFT_MONTHS, MAX_BATCHES, MAX_BATCH_SIZE, listGiftBatches, usedCount } from "@/lib/gift-codes";
import { GiftCodeMaker } from "@/components/admin/GiftCodeMaker";

export const metadata = { title: "Gift codes" };
export const dynamic = "force-dynamic";

export default async function GiftCodesPage() {
  if (!(await isOwner())) {
    return (
      <main className="page">
        <section className="card mx-auto max-w-md text-center">
          <span className="kicker">Owners only</span>
          <h1 className="h-display mt-2 text-3xl">Gift codes</h1>
          <p className="mt-2 text-[var(--ink-soft)]">Sign in with the owner account to view this page.</p>
          <Link href="/" className="btn btn-gold mt-5">
            Back home
          </Link>
        </section>
      </main>
    );
  }

  const batches = await listGiftBatches();
  return (
    <main className="page grid gap-5">
      <section className="card">
        <span className="kicker">Owner · Membership</span>
        <h1 className="h-display mt-2 text-3xl">
          <span className="h-gradient">Gift codes</span>
        </h1>
        <p className="mt-2 text-[var(--ink-soft)]">
          A gift code gives a family <strong>{GIFT_MONTHS} months of membership</strong>, free, with no card. Make a batch, print the
          cards or copy the codes, and hand them out. Each code works once. A family types it in under Account or Membership.
          When the {GIFT_MONTHS} months are up the membership simply ends, unless they subscribe.
        </p>
        <div className="mt-4">
          <GiftCodeMaker max={MAX_BATCH_SIZE} />
        </div>
      </section>

      <section className="card">
        <h2 className="h-display text-2xl">Batches made</h2>
        {batches.length === 0 ? (
          <p className="mt-2 text-[var(--ink-soft)]">None yet.</p>
        ) : (
          <ul className="gift-batches">
            {batches.map((b) => {
              const used = usedCount(b);
              return (
                <li key={b.id}>
                  <div>
                    <strong>{b.label}</strong>
                    <small>
                      Made {new Date(b.at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })} ·{" "}
                      {used} of {b.n} used
                    </small>
                  </div>
                  <Link href={`/print/gift-codes/${b.id}`} className="btn btn-ghost btn-sm">
                    Print or copy
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-3 text-sm text-[var(--ink-soft)]">
          Room for {MAX_BATCHES} batches ({batches.length} made).
        </p>
      </section>

      <Link href="/admin" className="btn btn-ghost justify-self-start">
        Back to the control room
      </Link>
    </main>
  );
}
