// Whether a membership counts as active. Kept free of server imports so the
// browser (use-membership) and the server (membership.ts and the game rules)
// use the very same test.
//
// A family is a member in one of two ways:
//   - a paid plan: Stripe says "active" or "trialing" (written by the webhook);
//   - a gift code: `codeUntil` holds the moment it runs out (unix seconds).
//     Nothing bills it or cancels it; it simply stops counting after that.

export interface MembershipLike {
  status?: string;
  codeUntil?: number | null;
}

/** When a redeemed gift code runs out (unix seconds), or null if there is none still running. */
export function codeEndsAt(m: MembershipLike, nowMs: number = Date.now()): number | null {
  return typeof m.codeUntil === "number" && m.codeUntil * 1000 > nowMs ? m.codeUntil : null;
}

export function membershipIsActive(m: MembershipLike, nowMs: number = Date.now()): boolean {
  return m.status === "active" || m.status === "trialing" || codeEndsAt(m, nowMs) !== null;
}
