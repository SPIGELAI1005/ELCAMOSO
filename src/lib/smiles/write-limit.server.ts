import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";

/** Separate, durable write limits for the loyalty subsystem. No process-local
 * fallback for credit-affecting actions. A database outage must not mint points.
 */
const LIMITS = { card: 30, referral: 8, redeem: 12 } as const;
const WINDOW_MS = 60 * 60_000;
type Action = keyof typeof LIMITS;

export async function consumeSmileWrite(
  userId: string,
  action: Action,
  now = Date.now(),
): Promise<boolean> {
  if (!process.env["DATABASE_URL"]) return false;
  const scope = `smiles:${action}`;
  const hash = createHash("sha256").update(scope).update(":").update(userId).digest("hex");
  try {
    return await getDb().transaction(async (tx) => {
      await tx.execute(sql`insert into auth_rate_limits (scope, key_hash)
        values (${scope}, ${hash}) on conflict do nothing`);
      const result = (await tx.execute(sql`select events_json from auth_rate_limits
        where scope = ${scope} and key_hash = ${hash} for update`)) as unknown as
        { rows: { events_json: unknown }[] } | { events_json: unknown }[];
      const records = Array.isArray(result) ? result : result.rows;
      if (!records[0] || !Array.isArray(records[0].events_json)) return false;
      const events = records[0].events_json.filter(
        (t): t is number => typeof t === "number" && Number.isFinite(t) && t > now - WINDOW_MS,
      );
      if (events.length >= LIMITS[action]) return false;
      events.push(now);
      await tx.execute(sql`update auth_rate_limits
        set events_json = ${JSON.stringify(events)}::jsonb, last_at = now(), updated_at = now()
        where scope = ${scope} and key_hash = ${hash}`);
      return true;
    });
  } catch {
    // Includes missing migration, unreachable DB or transaction failure.
    return false;
  }
}
