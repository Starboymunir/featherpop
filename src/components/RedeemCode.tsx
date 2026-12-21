"use client";

// "Have a gift code?" A family types in a code (the key printed on a card,
// like the ones that came inside CD cases) and gets three months of
// membership. No card, no price: this is the same in the Android app.

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useUser } from "@clerk/nextjs";
import { FpIcon } from "@/components/FpIcon";
import { redeemGiftCodeAction } from "@/lib/gift-code-actions";

/** As it is typed: capitals, in fours, dashes put in for you. */
function tidy(raw: string): string {
  const text = raw.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 12);
  return [text.slice(0, 4), text.slice(4, 8), text.slice(8, 12)].filter(Boolean).join("-");
}

export function RedeemCode() {
  const router = useRouter();
  const { user } = useUser();
  const [code, setCode] = useState("");
  const [busy, start] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || code.length < 14) return;
    start(async () => {
      const res = await redeemGiftCodeAction(code).catch(() => null);
      if (res?.ok) {
        const until = new Date(res.until * 1000).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
        setResult({ ok: true, text: `It worked! You are a member for ${res.months} months, until ${until}.` });
        setCode("");
        // Pick the new membership up everywhere: the signed-in user, then this page.
        await user?.reload().catch(() => {});
        router.refresh();
      } else {
        setResult({ ok: false, text: res?.reason ?? "Could not use the code just now. Try again in a moment." });
      }
    });
  }

  return (
    <form className="redeem-code" onSubmit={submit}>
      <label htmlFor="gift-code" className="redeem-code-title">
        <FpIcon name="gift" size={26} />
        Have a gift code?
      </label>
      <div className="redeem-code-row">
        <input
          id="gift-code"
          value={code}
          onChange={(e) => {
            setCode(tidy(e.target.value));
            if (result && !result.ok) setResult(null);
          }}
          placeholder="XXXX-XXXX-XXXX"
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          maxLength={14}
          aria-describedby="gift-code-note"
        />
        <button type="submit" className="btn btn-gold" disabled={busy || code.length < 14}>
          {busy ? "Checking…" : "Use code"}
        </button>
      </div>
      <p id="gift-code-note" className={`redeem-code-note ${result ? (result.ok ? "is-ok" : "is-bad") : ""}`} role="status">
        {result ? result.text : "A code gives 3 months of membership. No card needed."}
      </p>
    </form>
  );
}
