import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { sql } from "drizzle-orm";
import { getDb, setDbOverrideForTests } from "@/lib/db/client";
import { createTestDb } from "@/lib/db/test-client";
import { saveCard } from "./cards.server";
import {
  applyReferral,
  awardCard,
  qualifyReferral,
  awardShare,
  getLeaderboard,
  getSmileStatus,
  redeemItem,
  setSmileTheme,
} from "./rewards.server";
import { JOURNEY_SMILES } from "./policy";
import { consumeSmileWrite } from "./write-limit.server";

const A = "11111111-1111-4111-8111-111111111111";
const F = "22222222-2222-4222-8222-22222222222f";
const card = (j: string) => ({
  journeyId: j,
  distanceKm: 5,
  sound: "Racing V10",
  country: "DE",
  durationMs: 180_000,
  movingMs: 180_000,
  completedAt: Date.now(),
});

describe("safe Smiles rewards ledger (PGlite)", () => {
  const prev = process.env["DATABASE_URL"];
  let client: Awaited<ReturnType<typeof createTestDb>>["client"];
  async function seedUser(id: string, email = `${id}@example.test`) {
    await getDb().execute(
      sql`insert into users (id, email) values (${id}::uuid, ${email}) on conflict do nothing`,
    );
  }
  async function saveAndAward(user: string, journey: ReturnType<typeof card>, clientScore = 100) {
    await saveCard(user, {
      journeyId: journey.journeyId,
      profileId: "racing-v10",
      profileName: "Racing V10",
      score: clientScore,
      distanceKm: journey.distanceKm,
      result: {} as never,
    });
    // Model an old or manipulated client: score is present on a presentation card,
    // but does not influence the fixed server award.
    return awardCard(user, journey);
  }
  const grantRows = async (id: string) =>
    (
      (await getDb().execute(sql`select entitlement, expires_at, source from entitlement_grants
      where user_id = ${id}::uuid and kind = 'promo_entitlement'`)) as unknown as {
        rows: { entitlement: string; expires_at: Date | string | null; source: string }[];
      }
    ).rows;

  beforeEach(async () => {
    process.env["DATABASE_URL"] = "postgres://pglite-test/elcamoso";
    const test = await createTestDb();
    client = test.client;
    setDbOverrideForTests(test.db);
    await seedUser(A, "driver-a@example.test");
    await seedUser(F, "driver-f@example.test");
    await getDb().execute(
      sql`update users set founder_at = now(), founder_seat = 1 where id = ${F}::uuid`,
    );
  });
  afterEach(async () => {
    setDbOverrideForTests(null);
    await client?.close();
    if (prev === undefined) delete process.env["DATABASE_URL"];
    else process.env["DATABASE_URL"] = prev;
  });

  it("awards a fixed amount once per Berlin day, independently of card score, length and retries", async () => {
    expect((await saveAndAward(A, card("j1"), 100)).awarded).toBe(JOURNEY_SMILES);
    expect((await saveAndAward(A, card("j1"), 1)).awarded).toBe(0);
    expect(
      (
        await saveAndAward(A, {
          ...card("j2"),
          distanceKm: 50,
          durationMs: 3_600_000,
          movingMs: 3_600_000,
        })
      ).awarded,
    ).toBe(0);
    expect(await getSmileStatus(A)).toMatchObject({
      available: true,
      balance: 60,
      earnedToday: 60,
    });
    // Founder multiplier applies to the same fixed amount.
    expect((await saveAndAward(F, card("k1"), 1)).awarded).toBe(90);
    expect((await getSmileStatus(F)).refCode).toMatch(/^[a-z0-9]{8}$/);
    // Duplicate journey remains ineligible the next day (even after edit/delete).
    await getDb().execute(
      sql`update smile_ledger set created_at = now() - interval '1 day' where user_id = ${A}`,
    );
    expect((await saveAndAward(A, card("j1"))).awarded).toBe(0);
    expect((await saveAndAward(A, card("j3"))).awarded).toBe(60);
    expect((await getSmileStatus(A)).balance).toBe(120);
  });

  it("rejects incomplete or implausible summaries, old cards, and unpersisted cards", async () => {
    expect((await awardCard(A, card("not-saved"))).awarded).toBe(0);
    expect((await saveAndAward(A, { ...card("j1"), durationMs: 20_000 })).awarded).toBe(0);
    expect((await saveAndAward(A, { ...card("j2"), distanceKm: 200 })).awarded).toBe(0);
    expect((await saveAndAward(A, { ...card("j3"), movingMs: 400_000 })).awarded).toBe(0);
    expect(
      (await saveAndAward(A, { ...card("j4"), completedAt: Date.now() - 2 * 3600_000 })).awarded,
    ).toBe(0);
    expect(
      (await awardCard(A, { journeyId: "j1", distanceKm: 5, sound: "V10", country: "DE" })).awarded,
    ).toBe(0);
    expect((await getSmileStatus(A)).balance).toBe(0);
  });

  it("serializes concurrent claims into one award", async () => {
    await saveCard(A, {
      journeyId: "j1",
      profileId: "v10",
      profileName: "V10",
      score: 100,
      distanceKm: 5,
      result: {} as never,
    });
    await saveCard(A, {
      journeyId: "j2",
      profileId: "v10",
      profileName: "V10",
      score: 100,
      distanceKm: 5,
      result: {} as never,
    });
    const claims = await Promise.all([awardCard(A, card("j1")), awardCard(A, card("j2"))]);
    expect(claims.map((c) => c.awarded).sort((a, b) => a - b)).toEqual([0, 60]);
  });

  it("sharing neither grants new points nor erases historical bonuses", async () => {
    await getDb().execute(sql`insert into smile_ledger (user_id, amount, reason, ref)
      values (${A}, 20, 'share', 'old-share'), (${A}, 50, 'streak', 'old-streak')`);
    expect((await saveAndAward(A, card("s1"))).awarded).toBe(60);
    expect((await awardShare(A, "s1")).awarded).toBe(0);
    expect((await getSmileStatus(A)).balance).toBe(130);
    expect(await redeemItem(A, "theme-midnight")).toMatchObject({
      ok: false,
      error: "Not enough smiles yet.",
    });
    const board = await getLeaderboard(A);
    expect(board.byCountry.find((g) => g.key === "DE")?.rows[0]).toMatchObject({
      smiles: 60,
      me: true,
    });
    expect(board.bySound.some((g) => g.key === "Racing V10")).toBe(true);
  });

  it("status and redemption never fabricate spendable points from legacy card values", async () => {
    await saveCard(A, {
      journeyId: "legacy",
      profileId: "v10",
      profileName: "V10",
      score: 100,
      distanceKm: 30,
      result: {} as never,
    });
    expect(await getSmileStatus(A)).toMatchObject({ earned: 0, balance: 0 });
    expect(await redeemItem(A, "theme-midnight")).toMatchObject({ ok: false });
    // Already credited points and a historic earned level are untouched.
    await getDb().execute(sql`insert into smile_ledger (user_id,amount,reason,ref)
      values (${A}, 77, 'card', 'old')`);
    await getDb().execute(
      sql`update users set smile_level_peak = 'Joyrider' where id = ${A}::uuid`,
    );
    const status = await getSmileStatus(A);
    expect(status.balance).toBe(77);
    expect(status.level.name).toBe("Joyrider");
    expect(status.owned).toContain("theme-chrome");
  });

  it("redemption debits and extends durable entitlement once, including retries, preserving existing expiry", async () => {
    await getDb().execute(sql`insert into smile_ledger (user_id,amount,reason,ref)
      values (${A}, 2200, 'card', 'lifetime')`);
    const now = Date.now();
    const existingEnd = new Date(now + 7 * 86400_000);
    await getDb()
      .execute(sql`insert into entitlement_grants (user_id,kind,entitlement,expires_at,source)
      values (${A}::uuid, 'promo_entitlement','all_sound_profiles', ${existingEnd.toISOString()}::timestamptz, 'prior')`);
    expect((await redeemItem(A, "drive-plus-3d", now)).ok).toBe(true);
    const grants = await grantRows(A);
    expect(grants.length).toBeGreaterThan(1);
    expect(
      new Date(grants.find((g) => g.entitlement === "all_sound_profiles")!.expires_at!).getTime(),
    ).toBe(existingEnd.getTime() + 3 * 86400_000);
    expect((await getSmileStatus(A)).balance).toBe(1200);
    expect((await redeemItem(A, "drive-plus-3d", now + 1)).ok).toBe(false);
    expect((await getSmileStatus(A)).balance).toBe(1200);
  });

  it("rolls back the redemption debit when the entitlement grant fails", async () => {
    await getDb().execute(sql`insert into smile_ledger (user_id,amount,reason,ref)
      values (${A}, 1200, 'card', 'lifetime')`);
    await getDb().execute(sql`drop table entitlement_grants cascade`);
    expect((await redeemItem(A, "drive-plus-3d")).ok).toBe(false);
    expect((await getSmileStatus(A)).balance).toBe(1200);
  });

  const friend = (n: number) => `33333333-3333-4333-8333-${String(n).padStart(12, "0")}`;
  it("links a fresh referral once and pays only after a recent qualifying journey", async () => {
    const code = (await getSmileStatus(A)).refCode!;
    const B = friend(1);
    await seedUser(B);
    expect(await applyReferral(B, code)).toBe(true);
    expect(await applyReferral(B, code)).toBe(false);
    expect((await getSmileStatus(A)).balance).toBe(0);
    expect(await qualifyReferral(B)).toBeNull();
    await saveAndAward(B, { ...card("b1"), durationMs: 30_000 });
    expect(await grantRows(B)).toHaveLength(0);
    await saveAndAward(B, card("b2"));
    expect((await grantRows(A)).length).toBeGreaterThan(1);
    expect((await grantRows(B)).length).toBeGreaterThan(1);
    expect(await qualifyReferral(B)).toBeNull();
    const [a, b] = [await getSmileStatus(A), await getSmileStatus(B)];
    expect(a).toMatchObject({ balance: 100, inviteMonths: 1, inviteReward: { role: "inviter" } });
    expect(b.inviteReward?.role).toBe("friend");
  });

  it("caps referral rewards and inviter Drive+ months; qualifying friends retain their month", async () => {
    const code = (await getSmileStatus(A)).refCode!;
    for (let n = 1; n <= 7; n++) {
      const B = friend(n);
      await seedUser(B);
      expect(await applyReferral(B, code)).toBe(true);
      await saveAndAward(B, card(`c${n}`));
      expect((await grantRows(B)).length).toBeGreaterThan(1);
    }
    const s = await getSmileStatus(A);
    expect(s).toMatchObject({
      balance: 150,
      inviteMonths: 6,
      inviteReward: { role: "inviter-capped" },
    });
  });

  it("no self-referral and no referring existing accounts", async () => {
    const code = (await getSmileStatus(A)).refCode!;
    expect(await applyReferral(A, code)).toBe(false);
    const Old = friend(99);
    await seedUser(Old);
    await getDb().execute(
      sql`update users set created_at = now() - interval '4 days' where id = ${Old}::uuid`,
    );
    expect(await applyReferral(Old, code)).toBe(false);
  });

  it("bounds write attempts durably and fails closed on missing rate storage", async () => {
    const now = Date.now();
    const attempts = await Promise.all(
      Array.from({ length: 10 }, () => consumeSmileWrite(A, "referral", now)),
    );
    expect(attempts.filter(Boolean)).toHaveLength(8);
    expect(await consumeSmileWrite(F, "referral", now)).toBe(true);
    expect(await consumeSmileWrite(A, "referral", now + 60 * 60_000 + 1)).toBe(true);
    await getDb().execute(sql`drop table auth_rate_limits`);
    expect(await consumeSmileWrite(A, "redeem", now)).toBe(false);
  });

  it("fails soft without the database", async () => {
    delete process.env["DATABASE_URL"];
    expect((await getSmileStatus(A)).available).toBe(false);
    expect((await awardCard(A, card("x"))).awarded).toBe(0);
  });

  it("includes level themes for free and never charges them", async () => {
    await getDb().execute(
      sql`insert into smile_ledger (user_id, amount, reason, ref) values (${A}, 1226, 'card', 'lifetime')`,
    );
    const s = await getSmileStatus(A);
    expect(s.level.name).toBe("Grinner");
    expect(s.owned).toEqual(expect.arrayContaining(["theme-midnight", "theme-ember"]));
    expect(s.owned).not.toContain("theme-chrome");
    expect(await redeemItem(A, "theme-midnight")).toMatchObject({
      ok: false,
      error: "Already yours.",
    });
    expect((await getSmileStatus(A)).balance).toBe(s.balance);
    expect(await setSmileTheme(A, "theme-ember")).toBe(true);
    expect(await setSmileTheme(A, "theme-legend")).toBe(false);
  });
});
