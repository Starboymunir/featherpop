"use server";

// What the screens call for gift codes: a family spending one, and the owner
// making a batch. The rules are in gift-codes.ts.

import { currentUser } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { isOwnerUser } from "@/lib/owner";
import { makeGiftBatch, redeemGiftCode, type MakeResult, type RedeemResult } from "@/lib/gift-codes";

export async function redeemGiftCodeAction(code: string): Promise<RedeemResult> {
  const user = await currentUser();
  if (!user) return { ok: false, reason: "Sign in first." };
  if (typeof code !== "string" || code.length > 40) return { ok: false, reason: "That code is not right. Check it and try again." };
  const result = await redeemGiftCode(user.id, code);
  if (result.ok) revalidatePath("/", "layout");
  return result;
}

export async function makeGiftCodesAction(count: number, label: string): Promise<MakeResult> {
  const user = await currentUser();
  if (!user || !isOwnerUser(user)) return { ok: false, reason: "Not authorized." };
  const result = await makeGiftBatch(Number(count), String(label ?? ""));
  if (result.ok) revalidatePath("/admin/gift-codes");
  return result;
}
