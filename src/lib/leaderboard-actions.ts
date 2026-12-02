"use server";

import { revalidatePath } from "next/cache";
import { currentUser } from "@clerk/nextjs/server";
import { isOwnerUser } from "@/lib/owner";
import { settleWeek } from "@/lib/leaderboard";

/** Owner fallback: settle last week now (if the Monday job didn't run). */
export async function settleLastWeekAction(): Promise<{ ok: boolean; message: string }> {
  const me = await currentUser();
  if (!me || !isOwnerUser(me)) return { ok: false, message: "Not authorized." };
  const res = await settleWeek();
  if (!res.ok) return { ok: false, message: res.reason };
  revalidatePath("/leaderboard");
  const names = res.result.winners.map((w) => `${w.place}. ${w.nickname}`).join(", ");
  return {
    ok: true,
    message: res.alreadySettled
      ? "Last week was already settled."
      : names
        ? `Done! Gifts sent: ${names}.`
        : "Done — nobody played last week, so no gifts.",
  };
}
