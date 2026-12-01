// Server-side loader for the owner's /admin/subscriptions page: every family
// with a real Stripe subscription, most-inactive first.

import "server-only";
import { clerkClient } from "@clerk/nextjs/server";
import type { User } from "@clerk/nextjs/server";
import { isMemberActive, type Membership } from "@/lib/membership";
import type { ChildProfile, ChildProgress } from "@/lib/child-profile";
import { daysSince } from "@/lib/admin-activity";

export interface SubscriberRow {
  userId: string;
  name: string;
  email: string;
  kids: string[];
  status: string;
  active: boolean;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd?: number;
  idleDays: number | null;
  wordsFound: number;
}

function toRow(u: User, now: number): SubscriberRow | null {
  const m = (u.publicMetadata?.membership ?? {}) as Partial<Membership>;
  if (!m.stripeCustomerId) return null; // never subscribed through Stripe
  const children = (Array.isArray(u.publicMetadata?.children) ? u.publicMetadata.children : []) as ChildProfile[];
  const progress = Object.values((u.privateMetadata?.childProgress ?? {}) as Record<string, ChildProgress>);
  const email = u.emailAddresses?.[0]?.emailAddress ?? "—";
  const lastPlay = Math.max(0, ...progress.map((p) => (p.lastActiveDate ? Date.parse(p.lastActiveDate) : 0) || 0));
  return {
    userId: u.id,
    name: [u.firstName, u.lastName].filter(Boolean).join(" ").trim() || email,
    email,
    kids: children.map((c) => c.nickname),
    status: m.status ?? "none",
    active: isMemberActive({ status: m.status ?? "none" }),
    cancelAtPeriodEnd: Boolean(m.cancelAtPeriodEnd),
    currentPeriodEnd: m.currentPeriodEnd,
    idleDays: daysSince(Math.max(u.lastActiveAt ?? 0, u.lastSignInAt ?? 0, lastPlay) || null, now),
    wordsFound: progress.reduce((s, p) => s + (p.wordsFound ?? 0), 0),
  };
}

/** Stripe subscribers (current + cancelling + past), most inactive first. */
export async function loadSubscribers(now: number): Promise<SubscriberRow[]> {
  const client = await clerkClient();
  const rows: SubscriberRow[] = [];
  // Page through all users (Clerk max 500 per page).
  for (let offset = 0; offset < 5000; offset += 500) {
    const { data } = await client.users.getUserList({ limit: 500, offset, orderBy: "-created_at" });
    for (const u of data) {
      const r = toRow(u, now);
      if (r) rows.push(r);
    }
    if (data.length < 500) break;
  }
  const idle = (r: SubscriberRow) => (r.idleDays === null ? Infinity : r.idleDays);
  return rows.sort(
    (a, b) =>
      Number(b.active && !b.cancelAtPeriodEnd) - Number(a.active && !a.cancelAtPeriodEnd) ||
      idle(b) - idle(a),
  );
}
