import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db/client";
import { createTestDb, type TestDb } from "@/lib/db/test-client";
import { reserveAnalytics } from "./quota.server";

describe("analytics durable quota", () => {
  let db: TestDb;
  let client: Awaited<ReturnType<typeof createTestDb>>["client"];
  beforeAll(async () => {
    ({ db, client } = await createTestDb());
  });
  afterAll(async () => {
    await client.close();
  });
  it("serializes concurrent device attempts and recovers after an hour", async () => {
    const reserve = (now: number) =>
      reserveAnalytics(db as unknown as Db, "test-device", "test-ip", "test-secret", now);
    const results = await Promise.all(Array.from({ length: 28 }, () => reserve(1000)));
    expect(results.filter(Boolean)).toHaveLength(24);
    expect(await reserve(3601001)).toBe(true);
  });
});
