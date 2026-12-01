"use server";

// Owner-only subscription help from /admin. Lets the owner stop billing for a
// family that asked to cancel (e.g. after she reached out to a subscriber who
// hasn't been using the app). Cancels at the END of the paid period: they
// keep access until then and are never charged again. Refunds, if wanted, are
// done in the Stripe dashboard.

import { clerkClient, currentUser } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import type Stripe from "stripe";
import { isOwnerUser } from "@/lib/owner";
import { stripe } from "@/lib/stripe";
import type { Membership } from "@/lib/membership";

type Result = { ok: true; endsAt: number | null } | { ok: false; reason: string };

async function findSubscription(m: Membership): Promise<Stripe.Subscription | null> {
  if (m.stripeSubscriptionId) {
    try {
      return await stripe().subscriptions.retrieve(m.stripeSubscriptionId);
    } catch {
      /* fall back to listing by customer */
    }
  }
  if (!m.stripeCustomerId) return null;
  const { data } = await stripe().subscriptions.list({ customer: m.stripeCustomerId, limit: 10 });
  return data.find((s) => ["active", "trialing", "past_due", "unpaid"].includes(s.status)) ?? null;
}

function periodEnd(sub: Stripe.Subscription): number | null {
  const legacy = (sub as unknown as { current_period_end?: number }).current_period_end;
  return legacy ?? sub.items?.data?.[0]?.current_period_end ?? sub.cancel_at ?? null;
}

async function setCancel(targetUserId: string, cancel: boolean): Promise<Result> {
  const me = await currentUser();
  if (!me || !isOwnerUser(me)) return { ok: false, reason: "Not authorized." };

  const client = await clerkClient();
  const target = await client.users.getUser(targetUserId);
  const m = (target.publicMetadata?.membership ?? { status: "none" }) as Membership;

  let sub: Stripe.Subscription | null;
  try {
    sub = await findSubscription(m);
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : "Stripe error" };
  }
  if (!sub) return { ok: false, reason: "No active Stripe subscription found for this family." };

  try {
    sub = await stripe().subscriptions.update(sub.id, { cancel_at_period_end: cancel });
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : "Stripe error" };
  }
  const endsAt = periodEnd(sub);

  // Mirror immediately so /admin and the family's account reflect it now
  // (the webhook will confirm the same values).
  await client.users.updateUserMetadata(targetUserId, {
    publicMetadata: {
      membership: {
        ...m,
        stripeSubscriptionId: sub.id,
        cancelAtPeriodEnd: cancel,
        currentPeriodEnd: endsAt ?? m.currentPeriodEnd,
      } satisfies Membership,
    },
  });
  revalidatePath("/admin");
  return { ok: true, endsAt };
}

/** Stop future billing for this family (ends at the end of the paid period). */
export async function adminCancelSubscriptionAction(targetUserId: string): Promise<Result> {
  return setCancel(targetUserId, true);
}

/** Undo a pending cancellation (only possible before the period ends). */
export async function adminResumeSubscriptionAction(targetUserId: string): Promise<Result> {
  return setCancel(targetUserId, false);
}
