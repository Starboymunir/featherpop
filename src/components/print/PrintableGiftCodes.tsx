"use client";

import { useState } from "react";
import Link from "next/link";
import { Copy, Printer } from "lucide-react";

/** Owner: one batch of gift codes, as cards to print and cut out, or as text to copy. */
export function PrintableGiftCodes({
  label,
  months,
  codes,
  site,
}: {
  label: string;
  months: number;
  codes: { code: string; used: boolean }[];
  site: string;
}) {
  const [copied, setCopied] = useState(false);
  const fresh = codes.filter((c) => !c.used);

  async function copy() {
    try {
      await navigator.clipboard.writeText(fresh.map((c) => c.code).join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked: the codes are on the page to copy by hand */
    }
  }

  return (
    <>
      <section className="no-print mx-auto max-w-2xl p-4">
        <div className="card">
          <span className="kicker">Owner · Gift codes</span>
          <h1 className="h-display mt-2 text-3xl">
            <span className="h-gradient">{label}</span>
          </h1>
          <p className="mt-2 text-[var(--ink-soft)]">
            {fresh.length} of {codes.length} codes not used yet. Each gives {months} months of membership and works once. Only the
            unused ones print.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => window.print()} className="btn btn-gold" disabled={fresh.length === 0}>
              <Printer aria-hidden className="h-5 w-5" />
              Print the cards
            </button>
            <button type="button" onClick={copy} className="btn btn-ghost" disabled={fresh.length === 0}>
              <Copy aria-hidden className="h-5 w-5" />
              {copied ? "Copied!" : "Copy the codes"}
            </button>
            <Link href="/admin/gift-codes" className="btn btn-ghost">
              Back
            </Link>
          </div>
          {codes.some((c) => c.used) ? (
            <p className="gift-used-list">
              Used: {codes.filter((c) => c.used).map((c) => c.code).join(", ")}
            </p>
          ) : null}
        </div>
      </section>

      <section className="gift-sheet">
        {fresh.map((c) => (
          <article key={c.code} className="gift-card">
            <p className="gift-card-brand">Ms. Feather Pop</p>
            <p className="gift-card-what">{months} months of Adventure Membership</p>
            <p className="gift-card-code">{c.code}</p>
            <ol className="gift-card-steps">
              <li>
                Go to <strong>{site}</strong> and sign in.
              </li>
              <li>
                Open <strong>Account</strong> and find &ldquo;Have a gift code?&rdquo;
              </li>
              <li>Type this code. That&apos;s it!</li>
            </ol>
          </article>
        ))}
      </section>
    </>
  );
}
