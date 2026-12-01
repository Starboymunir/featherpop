// Stripe's no-code customer portal login page (activated in the Stripe
// dashboard, 2026-07-11). A permanent link: the customer enters their billing
// email, gets a one-time code, and can update their card or CANCEL. Safe to
// send in emails — used by the "manage subscription" button as a fallback and
// by the admin "Email them" helper.
export const PORTAL_LOGIN_URL =
  process.env.NEXT_PUBLIC_STRIPE_PORTAL_URL ??
  "https://billing.stripe.com/p/login/3cIcN51HMdJL0Aa0Zb6c000";
