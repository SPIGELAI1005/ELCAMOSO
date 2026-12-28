import { createHmac } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getDb, type Db } from "@/lib/db/client";
import { authRateLimits } from "@/lib/db/schema";

export const ANALYTICS_SCOPE = "analytics-ingest-v2";
const HOUR = 3600_000;
const bucket = (label: string, value: string, secret: string) =>
  label +
  "-" +
  (createHmac("sha256", secret)
    .update(label + ":" + value.slice(0, 128))
    .digest()
    .readUInt16BE() %
    4096);

export async function reserveAnalytics(
  db: Db,
  device: string,
  ip: string,
  secret: string,
  now = Date.now(),
) {
  // Fixed bucket count, never store the raw IP or device ID in the rate-limit table.
  const keys = ["global", bucket("ip", ip, secret), bucket("device", device, secret)];
  const caps = [3000, 120, 24];
  return db.transaction(async (tx) => {
    const records: number[][] = [];
    for (const keyHash of keys) {
      await tx
        .insert(authRateLimits)
        .values({ scope: ANALYTICS_SCOPE, keyHash })
        .onConflictDoNothing();
      const [row] = await tx
        .select({ events: authRateLimits.eventsJson })
        .from(authRateLimits)
        .where(and(eq(authRateLimits.scope, ANALYTICS_SCOPE), eq(authRateLimits.keyHash, keyHash)))
        .for("update");
      if (!row || !Array.isArray(row.events)) return false;
      records.push(row.events.filter((t) => Number.isFinite(t) && t > now - HOUR));
    }
    if (records.some((r, i) => r.length >= caps[i]!)) return false;
    for (const [i, keyHash] of keys.entries()) {
      await tx
        .update(authRateLimits)
        .set({ eventsJson: [...records[i]!, now], lastAt: new Date(now), updatedAt: new Date(now) })
        .where(and(eq(authRateLimits.scope, ANALYTICS_SCOPE), eq(authRateLimits.keyHash, keyHash)));
    }
    return true;
  });
}
export async function configuredAnalyticsQuota(
  request: Request,
  deviceId: string,
): Promise<"allowed" | "limited" | "unavailable"> {
  const secret = (
    process.env["ELCAMOSO_ACCOUNT_SESSION_SECRET"] ||
    process.env["GOOGLE_CLIENT_SECRET"] ||
    ""
  ).trim();
  if (secret.length < 16 || !process.env["DATABASE_URL"]) return "unavailable";
  try {
    const ip =
      process.env["VERCEL"] === "1"
        ? request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() || "anonymous"
        : "anonymous";
    return (await reserveAnalytics(getDb(), deviceId, ip, secret)) ? "allowed" : "limited";
  } catch {
    return "unavailable";
  }
}
