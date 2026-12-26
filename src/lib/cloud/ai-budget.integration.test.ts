import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { createTestDb, type TestDb } from "@/lib/db/test-client";
import { authRateLimits } from "@/lib/db/schema";
import { aiActorBucket, aiDailyBudget, reserveAiRequest } from "@/lib/cloud/ai-budget.server";

describe("durable AI quota", () => {
  let db: TestDb;
  let client: Awaited<ReturnType<typeof createTestDb>>["client"];
  beforeAll(async () => {
    ({ db, client } = await createTestDb());
  });
  beforeEach(async () => {
    await db.delete(authRateLimits).where(eq(authRateLimits.scope, "cloud-ai-v1"));
  });
  afterAll(async () => {
    await client.close();
  });
  const reserve = (bucket: string, limit: number, now = 123456789) =>
    reserveAiRequest(bucket, db as unknown as Db, limit, now);

  it("atomically reserves across actors and concurrent callers without overspending", async () => {
    const attempts = await Promise.all([...Array(10)].map((_, i) => reserve(`actor-${i}`, 3)));
    expect(attempts.filter(Boolean)).toHaveLength(3);
    const rows = await db
      .select()
      .from(authRateLimits)
      .where(eq(authRateLimits.scope, "cloud-ai-v1"));
    const global = rows.find((row) => row.keyHash === "global");
    expect(global?.eventsJson).toHaveLength(3);
  });

  it("applies per-bucket and global minute limits, recovering after the window without increasing the daily budget", async () => {
    for (let i = 0; i < 4; i++) expect(await reserve("actor-1", 250, 1_000)).toBe(true);
    expect(await reserve("actor-1", 250, 1_000)).toBe(false);
    for (let i = 2; i < 10; i++) expect(await reserve(`actor-${i}`, 250, 1_000)).toBe(true);
    expect(await reserve("actor-250", 250, 1_000)).toBe(false);
    expect(await reserve("actor-1", 250, 61_000)).toBe(true);
    expect(await reserve("actor-1", 13, 61_000)).toBe(false);
  });

  it("releases rolling daily reservations and bounds stored rows and configured budget", async () => {
    expect(await reserve("actor-1", 1, 1_000)).toBe(true);
    expect(await reserve("actor-2", 1, 200_000)).toBe(false);
    expect(await reserve("actor-1", 1, 86_401_000)).toBe(true);
    expect(await reserve("unbounded-random-id", 1)).toBe(false);
    expect(aiActorBucket("127.0.0.1", "key")).toMatch(/^actor-\d{1,3}$/);
    expect(aiDailyBudget("100000")).toBe(2000);
    expect(aiDailyBudget("bad")).toBe(0);
    expect(aiDailyBudget("0")).toBe(0);
  });
});
