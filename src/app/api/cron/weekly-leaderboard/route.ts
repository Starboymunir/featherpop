// GET /api/cron/weekly-leaderboard
// Called by Vercel Cron every Monday (see vercel.json). Settles last week's
// Weekly Word Race and gives the top 3 their feather gifts. Idempotent.
// Vercel sends "Authorization: Bearer $CRON_SECRET" when CRON_SECRET is set
// in the project's environment variables.

import { NextRequest, NextResponse } from "next/server";
import { settleWeek } from "@/lib/leaderboard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 500 });
  if (req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const res = await settleWeek();
  return NextResponse.json(res, { status: res.ok ? 200 : 500 });
}
