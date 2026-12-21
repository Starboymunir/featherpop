// Gift codes: a code that gives a family three months of membership, like the
// key printed inside a CD case. The owner makes a batch in the control room,
// prints or sends the codes, and a family types one in under Account or
// Membership. No card, no Stripe: the code sets `membership.codeUntil` on the
// family's account (see membership-status.ts) and is then spent.
//
// There is no database, so the codes themselves are not stored. A batch is a
// two-letter id, a secret key and a count; code number i of a batch is worked
// out from those (an HMAC), so it can be checked without a list. What IS kept
// is which numbers have been used: one bit per code. All of it lives on the
// owner account (privateMetadata.giftCodes), about 130 bytes a batch.

import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { clerkClient } from "@clerk/nextjs/server";
import { getOwnerUserId } from "@/lib/owner";

/** How long a code gives. */
export const GIFT_MONTHS = 3;
/** Most codes in one batch, and most batches kept (the owner account has little room). */
export const MAX_BATCH_SIZE = 200;
export const MAX_BATCHES = 24;

// Letters and digits that cannot be mistaken for one another (no I, L, O, U).
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export interface GiftBatch {
  /** Two characters; the first two of every code in the batch. */
  id: string;
  /** Secret the codes are worked out from. Never leaves the server. */
  key: string;
  /** How many codes. */
  n: number;
  /** Which have been used: one bit each, base64. */
  used: string;
  /** When it was made (ms). */
  at: number;
  /** What the owner called it ("Park show, March"). */
  label: string;
  months: number;
}

const encode = (value: number, width: number): string => {
  let out = "";
  for (let i = 0; i < width; i++) {
    out = ALPHABET[value % 32] + out;
    value = Math.floor(value / 32);
  }
  return out;
};
const decode = (text: string): number => [...text].reduce((v, ch) => v * 32 + ALPHABET.indexOf(ch), 0);

/** The eight characters that prove a code is real: 40 bits of an HMAC. */
function signature(batch: Pick<GiftBatch, "id" | "key">, index: number): string {
  const mac = createHmac("sha256", batch.key).update(`${batch.id}:${index}`).digest();
  let out = "";
  let bits = 0;
  let acc = 0;
  for (let i = 0; out.length < 8; i++) {
    acc = (acc << 8) | mac[i];
    bits += 8;
    while (bits >= 5 && out.length < 8) {
      out += ALPHABET[(acc >> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return out;
}

/** Code number `index` of a batch, as twelve characters. */
export function codeOf(batch: Pick<GiftBatch, "id" | "key">, index: number): string {
  return batch.id + encode(index, 2) + signature(batch, index);
}

/** XXXX-XXXX-XXXX, the way it is printed. */
export function formatCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8, 12)}`;
}

/** What someone typed, tidied: capitals, look-alike letters put right, dashes and spaces dropped. */
export function normalizeCode(input: string): string | null {
  const text = input
    .toUpperCase()
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1")
    .replace(/U/g, "V")
    .replace(/[^0-9A-Z]/g, "");
  if (text.length !== 12 || [...text].some((ch) => !ALPHABET.includes(ch))) return null;
  return text;
}

const bytesOf = (used: string, n: number): Uint8Array => {
  const bytes = new Uint8Array(Math.ceil(n / 8));
  bytes.set(Buffer.from(used || "", "base64").subarray(0, bytes.length));
  return bytes;
};
export const isUsed = (batch: Pick<GiftBatch, "used" | "n">, index: number): boolean =>
  (bytesOf(batch.used, batch.n)[index >> 3] & (1 << (index & 7))) !== 0;
const withBit = (batch: Pick<GiftBatch, "used" | "n">, index: number, on: boolean): string => {
  const bytes = bytesOf(batch.used, batch.n);
  if (on) bytes[index >> 3] |= 1 << (index & 7);
  else bytes[index >> 3] &= ~(1 << (index & 7));
  return Buffer.from(bytes).toString("base64");
};
export const usedCount = (batch: Pick<GiftBatch, "used" | "n">): number => {
  let count = 0;
  for (let i = 0; i < batch.n; i++) if (isUsed(batch, i)) count++;
  return count;
};

async function readStore(): Promise<{ ownerId: string; batches: GiftBatch[] } | null> {
  const ownerId = await getOwnerUserId();
  if (!ownerId) return null;
  const client = await clerkClient();
  const owner = await client.users.getUser(ownerId);
  const stored = owner.privateMetadata?.giftCodes as { batches?: GiftBatch[] } | undefined;
  return { ownerId, batches: Array.isArray(stored?.batches) ? stored.batches : [] };
}

async function writeStore(ownerId: string, batches: GiftBatch[]): Promise<void> {
  const client = await clerkClient();
  await client.users.updateUserMetadata(ownerId, { privateMetadata: { giftCodes: { batches } } });
}

/** Every batch, newest first (for the control room). */
export async function listGiftBatches(): Promise<GiftBatch[]> {
  const store = await readStore();
  return store ? [...store.batches].sort((a, b) => b.at - a.at) : [];
}

export async function getGiftBatch(id: string): Promise<GiftBatch | null> {
  const store = await readStore();
  return store?.batches.find((b) => b.id === id) ?? null;
}

export type MakeResult = { ok: true; id: string } | { ok: false; reason: string };

/** Make a new batch of codes. The caller has already checked this is the owner. */
export async function makeGiftBatch(count: number, label: string): Promise<MakeResult> {
  const n = Math.floor(count);
  if (!Number.isFinite(n) || n < 1 || n > MAX_BATCH_SIZE) return { ok: false, reason: `Make between 1 and ${MAX_BATCH_SIZE} codes at a time.` };
  const store = await readStore();
  if (!store) return { ok: false, reason: "The owner account was not found." };
  if (store.batches.length >= MAX_BATCHES) return { ok: false, reason: `There is room for ${MAX_BATCHES} batches. Ask for older ones to be cleared.` };
  let id = "";
  do {
    id = encode(randomBytes(2).readUInt16BE(0) % 1024, 2);
  } while (store.batches.some((b) => b.id === id));
  const batch: GiftBatch = {
    id,
    key: randomBytes(12).toString("base64url"),
    n,
    used: "",
    at: Date.now(),
    label: label.trim().slice(0, 40) || "Gift codes",
    months: GIFT_MONTHS,
  };
  try {
    await writeStore(store.ownerId, [...store.batches, batch]);
  } catch {
    return { ok: false, reason: "Could not save the new codes. Try a smaller batch." };
  }
  return { ok: true, id };
}

export type RedeemResult =
  | { ok: true; until: number; months: number }
  | { ok: false; reason: string };

/** Spend a code for this account: three more months of membership. */
export async function redeemGiftCode(userId: string, input: string): Promise<RedeemResult> {
  const code = normalizeCode(input);
  const wrong: RedeemResult = { ok: false, reason: "That code is not right. Check it and try again." };
  if (!code) return wrong;
  const store = await readStore();
  if (!store) return { ok: false, reason: "Codes cannot be used just now. Try again later." };
  const batch = store.batches.find((b) => b.id === code.slice(0, 2));
  const index = decode(code.slice(2, 4));
  if (!batch || index >= batch.n) return wrong;
  const given = Buffer.from(code.slice(4));
  const real = Buffer.from(signature(batch, index));
  if (given.length !== real.length || !timingSafeEqual(given, real)) return wrong;
  if (isUsed(batch, index)) return { ok: false, reason: "That code has already been used." };

  const client = await clerkClient();
  const user = await client.users.getUser(userId);
  const membership = (user.publicMetadata?.membership ?? {}) as { status?: string; codeUntil?: number };
  if (membership.status === "active" || membership.status === "trialing") {
    return { ok: false, reason: "You already have a membership. Keep the code for later, or give it to a friend." };
  }

  // From today, or from the end of a code that is still running.
  const nowMs = Date.now();
  const startMs = typeof membership.codeUntil === "number" && membership.codeUntil * 1000 > nowMs ? membership.codeUntil * 1000 : nowMs;
  const end = new Date(startMs);
  end.setMonth(end.getMonth() + batch.months);
  const until = Math.floor(end.getTime() / 1000);

  // Spend the code first, so it can never be used twice; if the family's
  // account then cannot be updated, hand the code back.
  const spent = store.batches.map((b) => (b.id === batch.id ? { ...b, used: withBit(b, index, true) } : b));
  try {
    await writeStore(store.ownerId, spent);
  } catch {
    return { ok: false, reason: "Could not use the code just now. Try again in a moment." };
  }
  try {
    const usedBefore = Array.isArray(user.privateMetadata?.giftCodesUsed) ? (user.privateMetadata.giftCodesUsed as string[]) : [];
    await client.users.updateUserMetadata(userId, {
      publicMetadata: { membership: { codeUntil: until } },
      privateMetadata: { giftCodesUsed: [...usedBefore, formatCode(code)].slice(-6) },
    });
  } catch {
    await writeStore(store.ownerId, store.batches).catch(() => {});
    return { ok: false, reason: "Could not use the code just now. Try again in a moment." };
  }
  return { ok: true, until, months: batch.months };
}
