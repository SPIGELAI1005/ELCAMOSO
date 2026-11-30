/**
 * Shared rate-limit persistence. Prefers Postgres (auth_rate_limits) so limits
 * hold across serverless instances, and falls back to in-memory Maps if
 * DATABASE_URL is missing or the table is not available yet.
 */
import { eq, and } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { authRateLimits } from "@/lib/db/schema";

export type RateLimitRecord = {
  events: number[];
  lastAt: number | null;
  lockedUntil: number | null;
};

const memory = new Map<string, RateLimitRecord>();

function memKey(scope: string, keyHash: string): string {
  return `${scope}:${keyHash}`;
}

function emptyRecord(): RateLimitRecord {
  return { events: [], lastAt: null, lockedUntil: null };
}

function clone(record: RateLimitRecord): RateLimitRecord {
  return {
    events: [...record.events],
    lastAt: record.lastAt,
    lockedUntil: record.lockedUntil,
  };
}

export function resetRateLimitStoreForTests(): void {
  memory.clear();
}

export async function loadRateLimit(scope: string, keyHash: string): Promise<RateLimitRecord> {
  const fallback = memory.get(memKey(scope, keyHash)) ?? emptyRecord();
  if (!process.env["DATABASE_URL"]) return clone(fallback);
  try {
    const db = getDb();
    const [row] = await db
      .select()
      .from(authRateLimits)
      .where(and(eq(authRateLimits.scope, scope), eq(authRateLimits.keyHash, keyHash)))
      .limit(1);
    if (!row) return clone(fallback);
    const events = Array.isArray(row.eventsJson)
      ? row.eventsJson.filter((value): value is number => typeof value === "number")
      : [];
    const rec: RateLimitRecord = {
      events,
      lastAt: row.lastAt ? row.lastAt.getTime() : null,
      lockedUntil: row.lockedUntil ? row.lockedUntil.getTime() : null,
    };
    memory.set(memKey(scope, keyHash), rec);
    return clone(rec);
  } catch {
    return clone(fallback);
  }
}

export async function saveRateLimit(
  scope: string,
  keyHash: string,
  record: RateLimitRecord,
): Promise<void> {
  const stored = clone(record);
  memory.set(memKey(scope, keyHash), stored);
  if (!process.env["DATABASE_URL"]) return;
  try {
    const db = getDb();
    await db
      .insert(authRateLimits)
      .values({
        scope,
        keyHash,
        eventsJson: stored.events,
        lastAt: stored.lastAt ? new Date(stored.lastAt) : null,
        lockedUntil: stored.lockedUntil ? new Date(stored.lockedUntil) : null,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [authRateLimits.scope, authRateLimits.keyHash],
        set: {
          eventsJson: stored.events,
          lastAt: stored.lastAt ? new Date(stored.lastAt) : null,
          lockedUntil: stored.lockedUntil ? new Date(stored.lockedUntil) : null,
          updatedAt: new Date(),
        },
      });
  } catch {
    // Memory still holds the limit for this instance.
  }
}

export async function assertWindowedRateLimit(opts: {
  scope: string;
  keyHash: string;
  max: number;
  windowMs: number;
  message: string;
  now?: number;
}): Promise<void> {
  const now = opts.now ?? Date.now();
  const rec = await loadRateLimit(opts.scope, opts.keyHash);
  rec.events = rec.events.filter((at) => now - at < opts.windowMs);
  if (rec.events.length >= opts.max) {
    throw new Error(opts.message);
  }
  rec.events.push(now);
  rec.lastAt = now;
  await saveRateLimit(opts.scope, opts.keyHash, rec);
}
