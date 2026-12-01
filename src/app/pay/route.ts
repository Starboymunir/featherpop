// GET /pay
// Public "Park Adventure Pass" ($1) link. Ms. Feather Pop presents live in
// parks; families pay a small $1 fee to join. Public "pay $1" link — this is the URL encoded in the printable QR code
// (/admin/pay-qr). Anyone who opens it (no sign-in needed) is redirected
// straight to a Stripe Checkout page for a one-time $1 payment. Payments
// show up in the Stripe dashboard; no app account is touched, so the
// webhook ignores them (it only handles subscription sessions).

import { NextRequest, NextResponse } from "next/server";
import {
  PAY_LINK_AMOUNT_CENTS,
  PAY_LINK_DESCRIPTION,
  PAY_LINK_PRODUCT_NAME,
  stripe,
} from "@/lib/stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const origin = process.env.NEXT_PUBLIC_APP_URL ?? req.nextUrl.origin;
  try {
    const session = await stripe().checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: PAY_LINK_AMOUNT_CENTS,
            product_data: {
              name: PAY_LINK_PRODUCT_NAME,
              description: PAY_LINK_DESCRIPTION,
            },
          },
        },
      ],
      metadata: { source: "pay-link-qr" },
      success_url: `${origin}/pay/thanks`,
      cancel_url: `${origin}/pay/thanks?canceled=1`,
    });
    if (!session.url) throw new Error("Stripe did not return a checkout URL");
    return NextResponse.redirect(session.url, 303);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Stripe error";
    return new NextResponse(`Payment is unavailable right now: ${message}`, {
      status: 500,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
}
