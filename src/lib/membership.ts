// Server-side helpers for reading a user's membership status.
// Source of truth: Clerk publicMetadata.membership, written by the Stripe
// webhook handler (a paid plan) and by a redeemed gift code (`codeUntil`).
// This file is server-only — do NOT import from client code.

import { auth, currentUser } from "@clerk/nextjs/server";
import { isOwnerUser } from "@/lib/owner";
import { membershipIsActive } from "@/lib/membership-status";

export type MembershipStatus =
  | "active"
  | "trialing"
  | "past_due"
  | "canceled"
  | "none";

export type Membership = {
  status: MembershipStatus;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  currentPeriodEnd?: number; // unix seconds
  trialEnd?: number; // unix seconds
  // Subscription is set to end at currentPeriodEnd (canceled by the parent in
  // the Stripe portal or by the owner from /admin). No further charges.
  cancelAtPeriodEnd?: boolean;
  // A redeemed gift code keeps the membership on until this moment (unix
  // seconds), whatever `status` says. See gift-codes.ts.
  codeUntil?: number;
};

export async function getMembership(): Promise<Membership> {
  const user = await currentUser();
  if (!user) return { status: "none" };
  // Owner accounts are treated as active members (full access for testing /
  // running the platform, no Stripe subscription needed).
  if (isOwnerUser(user)) return { status: "active" };
  const m = (user.publicMetadata?.membership ?? {}) as Partial<Membership>;
  return { status: m.status ?? "none", ...m };
}

/** A paid plan that is active or on trial, or a gift code that has not run out. */
export function isMemberActive(m: Membership): boolean {
  return membershipIsActive(m);
}

export async function requireUserId(): Promise<string> {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");
  return userId;
}
