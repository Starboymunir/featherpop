"use client";

import { useState, useTransition } from "react";
import { Ban, CreditCard, Mail, RotateCcw } from "lucide-react";
import {
  adminCancelSubscriptionAction,
  adminResumeSubscriptionAction,
} from "@/lib/admin-subscription-actions";
import { PORTAL_LOGIN_URL } from "@/lib/stripe-portal";

function fmtDate(unixSeconds: number | null | undefined) {
  return unixSeconds ? new Date(unixSeconds * 1000).toLocaleDateString() : null;
}

/**
 * Owner tools for one paying family: reach out (pre-written email with the
 * self-serve cancel link) or cancel for them. Shown in the expanded /admin row.
 */
export function AdminSubscriptionPanel({
  userId,
  name,
  email,
  status,
  lastActiveLabel,
  cancelAtPeriodEnd: initialCancel,
  currentPeriodEnd: initialEnd,
}: {
  userId: string;
  name: string;
  email: string;
  status: string;
  lastActiveLabel: string;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd?: number;
}) {
  const [pending, startTransition] = useTransition();
  const [cancelling, setCancelling] = useState(initialCancel);
  const [endsAt, setEndsAt] = useState<number | undefined>(initialEnd);
  const [msg, setMsg] = useState<string | null>(null);

  const firstName = name.includes("@") ? "" : ` ${name.split(" ")[0]}`;
  const subject = "Your Ms. Feather Pop membership";
  const body = `Hi${firstName},

This is Chanel from Ms. Feather Pop! I noticed you haven't had a chance to use the app in a while, and I want to make sure your membership is still worth it for your family.

If you'd like to keep it, wonderful — I'd love to help your little one get started again. Just reply to this email.

If you'd rather cancel, that's completely okay. You can do it yourself in a minute here (enter this email address and Stripe sends you a code):
${PORTAL_LOGIN_URL}

Or simply reply "cancel" and I'll cancel it for you — no more charges.

Thank you for supporting Ms. Feather Pop!
Chanel`;
  const mailto = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  function run(cancel: boolean) {
    if (
      cancel &&
      !window.confirm(
        `Cancel ${name}'s membership?\n\nThey won't be charged again. They keep access until the end of the period they already paid for.`,
      )
    )
      return;
    setMsg(null);
    startTransition(async () => {
      const res = cancel
        ? await adminCancelSubscriptionAction(userId)
        : await adminResumeSubscriptionAction(userId);
      if (!res.ok) {
        setMsg(res.reason);
        return;
      }
      setCancelling(cancel);
      if (res.endsAt) setEndsAt(res.endsAt);
      setMsg(cancel ? "Cancelled — no further charges." : "Cancellation undone — membership continues.");
    });
  }

  const end = fmtDate(endsAt);

  return (
    <div className="admin-sub-panel">
      <span className="kicker">
        <CreditCard aria-hidden className="h-4 w-4" />
        Subscription
      </span>
      <p className="text-sm">
        Status: <strong>{status}</strong>
        {cancelling ? (
          <> · <strong className="text-red-600">cancelled{end ? `, access ends ${end}` : ""}</strong></>
        ) : end ? (
          <> · renews {end}</>
        ) : null}
        {" · "}Last active: <strong>{lastActiveLabel}</strong>
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <a href={mailto} className="btn btn-ghost btn-sm">
          <Mail aria-hidden className="h-4 w-4" />
          Email them
        </a>
        {cancelling ? (
          <button type="button" onClick={() => run(false)} disabled={pending} className="btn btn-ghost btn-sm">
            <RotateCcw aria-hidden className="h-4 w-4" />
            {pending ? "Working…" : "Undo cancel"}
          </button>
        ) : (
          <button type="button" onClick={() => run(true)} disabled={pending} className="btn btn-ghost btn-sm text-red-600">
            <Ban aria-hidden className="h-4 w-4" />
            {pending ? "Cancelling…" : "Cancel subscription"}
          </button>
        )}
      </div>
      {msg ? <p className="mt-2 text-sm font-bold">{msg}</p> : null}
    </div>
  );
}
