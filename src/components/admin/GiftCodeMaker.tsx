"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { makeGiftCodesAction } from "@/lib/gift-code-actions";

/** Owner: make a new batch of gift codes, then go to its printable sheet. */
export function GiftCodeMaker({ max }: { max: number }) {
  const router = useRouter();
  const [count, setCount] = useState(25);
  const [label, setLabel] = useState("");
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function make(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    start(async () => {
      const res = await makeGiftCodesAction(count, label).catch(() => null);
      if (res?.ok) router.push(`/print/gift-codes/${res.id}`);
      else setError(res?.reason ?? "Could not make the codes. Try again.");
    });
  }

  return (
    <form onSubmit={make} className="gift-maker">
      <label className="field">
        <span>What are they for?</span>
        <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Park show, March" maxLength={40} />
      </label>
      <label className="field">
        <span>How many codes?</span>
        <select value={count} onChange={(e) => setCount(Number(e.target.value))}>
          {[1, 10, 25, 50, 100, 200].filter((n) => n <= max).map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className="btn btn-gold" disabled={busy}>
        {busy ? "Making…" : "Make codes"}
      </button>
      {error ? (
        <p className="gift-maker-error" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
