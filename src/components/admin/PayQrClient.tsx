"use client";

import { useState } from "react";
import Link from "next/link";
import { Copy, Printer } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";

/** Owner view of the public "pay $1" link + a printable QR sign. */
export function PayQrClient({ url, label }: { url: string; label: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked — the link is visible to copy by hand */
    }
  }

  return (
    <>
      <section className="no-print mx-auto max-w-2xl p-4">
        <div className="card">
          <span className="kicker">Owner · Payments</span>
          <h1 className="h-display mt-2 text-3xl">
            <span className="h-gradient">Pay {label} link &amp; QR</span>
          </h1>
          <p className="mt-2 text-[var(--ink-soft)]">
            Anyone who opens this link or scans the QR is taken straight to a
            secure Stripe checkout to pay {label}. No account needed. Payments
            appear in your Stripe dashboard.
          </p>
          <p className="mt-3 break-all rounded-xl bg-white/10 p-3 font-mono text-sm">
            {url}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={copy} className="btn btn-gold">
              <Copy aria-hidden className="h-5 w-5" />
              {copied ? "Copied!" : "Copy link"}
            </button>
            <button type="button" onClick={() => window.print()} className="btn btn-ghost">
              <Printer aria-hidden className="h-5 w-5" />
              Print QR sign
            </button>
            <Link href="/admin" className="btn btn-ghost">
              Back to admin
            </Link>
          </div>
        </div>
      </section>

      <section className="qr-card mx-auto my-6 flex max-w-md flex-col items-center gap-4 rounded-3xl bg-white p-8 text-center text-[#1a0f3a]">
        <h2 className="h-display text-3xl">Ms. Feather Pop</h2>
        <p className="text-lg font-bold">Scan to pay {label}</p>
        <QRCodeSVG
          value={url}
          size={280}
          bgColor="#ffffff"
          fgColor="#1a0f3a"
          level="H"
          marginSize={2}
        />
        <p className="text-sm">📷 Point your phone camera at the code</p>
      </section>
    </>
  );
}
