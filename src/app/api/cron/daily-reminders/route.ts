// GET /api/cron/daily-reminders
// Called by Vercel Cron every hour (see vercel.json). Sends the daily reminder
// to each device where it is now the hour the parent chose — at most one a
// day per device (see daily-reminders.ts). Safe to call more often.
// Vercel sends "Authorization: Bearer $CRON_SECRET" when CRON_SECRET is set
// in the project's environment variables.

import { NextRequest, NextResponse } from "next/server";
import { runDailyReminders } from "@/lib/daily-reminders";
import { pushReady } from "@/lib/push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  // Reminders are switched off until the push keys are set: nothing to do,
  // and no error every hour in the logs.
  if (!pushReady()) return NextResponse.json({ ok: true, skipped: "push keys not configured" });
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 500 });
  if (req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const res = await runDailyReminders();
  return NextResponse.json(res, { status: res.ok ? 200 : 500 });
}
