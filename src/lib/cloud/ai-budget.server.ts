import { createHmac } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getDb, type Db } from "@/lib/db/client";
import { authRateLimits } from "@/lib/db/schema";

const DAY_MS = 86400_000;
const MINUTE_MS = 60_000;
const SCOPE = "cloud-ai-v1";
const BUCKETS = 256;
const GLOBAL_PER_MINUTE = 12;
const BUCKET_PER_MINUTE = 4;
const DEFAULT_PER_DAY = 250;
const ABSOLUTE_MAX_PER_DAY = 2_000;

export function aiDailyBudget(raw = process.env["ELCAMOSO_AI_DAILY_REQUEST_LIMIT"]): number {
  if (raw === undefined || raw.trim() === "") return DEFAULT_PER_DAY;
  if (!/^\d+$/.test(raw)) return 0;
  return Math.min(Number(raw), ABSOLUTE_MAX_PER_DAY);
}

/** Fixed number of privacy-preserving buckets; no IP/account identifiers in storage. */
export function aiActorBucket(actor: string, key: string): string {
  const digest = createHmac("sha256", key).update(actor.slice(0, 128)).digest();
  return `actor-${digest[0]! % BUCKETS}`;
}

export function recentAiReservations(
  events: readonly number[],
  now: number,
  windowMs: number,
): number[] {
  return events.filter((event) => Number.isFinite(event) && now - event < windowMs);
}

/**
 * A global rolling daily & minute cap across every server instance. Per-actor buckets
 * add a soft fairness cap. Only a fixed 257 rows can exist; serialize on the global
 * row so concurrent requests cannot overspend. Reserve before the API call, including failures.
 * No in-memory fallback: without durable quota storage cloud AI stays off.
 */
export async function reserveAiRequest(
  actorBucket: string,
  db: Db,
  dailyLimit: number,
  now = Date.now(),
): Promise<boolean> {
  if (
    !/^actor-(?:\d{1,2}|1\d\d|2[0-4]\d|25[0-5])$/.test(actorBucket) ||
    !Number.isInteger(dailyLimit) ||
    dailyLimit <= 0 ||
    dailyLimit > ABSOLUTE_MAX_PER_DAY
  )
    return false;
  return db.transaction(async (tx) => {
    const keys = ["global", actorBucket];
    const records: number[][] = [];
    // All transactions acquire these two locks in the same order.
    for (const keyHash of keys) {
      await tx.insert(authRateLimits).values({ scope: SCOPE, keyHash }).onConflictDoNothing();
      const [row] = await tx
        .select({ events: authRateLimits.eventsJson })
        .from(authRateLimits)
        .where(and(eq(authRateLimits.scope, SCOPE), eq(authRateLimits.keyHash, keyHash)))
        .for("update");
      if (!row || !Array.isArray(row.events)) return false;
      records.push(row.events);
    }
    const global = recentAiReservations(records[0]!, now, DAY_MS);
    const actor = recentAiReservations(records[1]!, now, MINUTE_MS);
    if (
      global.length >= dailyLimit ||
      recentAiReservations(global, now, MINUTE_MS).length >= GLOBAL_PER_MINUTE ||
      actor.length >= BUCKET_PER_MINUTE
    )
      return false;
    for (const [i, keyHash] of keys.entries()) {
      await tx
        .update(authRateLimits)
        .set({
          eventsJson: [...(i === 0 ? global : actor), now],
          lastAt: new Date(now),
          updatedAt: new Date(now),
        })
        .where(and(eq(authRateLimits.scope, SCOPE), eq(authRateLimits.keyHash, keyHash)));
    }
    return true;
  });
}

export async function reserveConfiguredAiRequest(key: string): Promise<boolean> {
  const max = aiDailyBudget();
  if (!max || !process.env["DATABASE_URL"]) return false;
  try {
    const { getRequestHeader } = await import("@tanstack/react-start/server");
    // Only a hosting-platform proxy field; missing/not-on-Vercel requests share an anonymous bucket.
    const actor =
      process.env["VERCEL"] === "1"
        ? getRequestHeader("x-vercel-forwarded-for")?.split(",")[0]?.trim() || "anonymous"
        : "anonymous";
    return await reserveAiRequest(aiActorBucket(actor, key), getDb(), max);
  } catch {
    // Missing migration, DB outage, or unavailable proxy context = local fallback.
    return false;
  }
}
