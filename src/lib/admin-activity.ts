// Shared (server + client) admin activity settings.

/** Paying families idle this many days get the 💤 "inactive" flag in /admin. */
export const INACTIVE_DAYS = 14;

const DAY_MS = 86_400_000;

/** Whole days since `ms` (null if never active). */
export function daysSince(ms: number | null, now: number): number | null {
  return ms ? Math.max(0, Math.floor((now - ms) / DAY_MS)) : null;
}

export function lastActiveText(days: number | null): string {
  if (days === null) return "never";
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
}

/** Request-time clock for server pages (kept out of component bodies). */
export function nowMs(): number {
  return Date.now();
}
