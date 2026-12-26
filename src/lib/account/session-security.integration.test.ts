import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createSessionFromVerifiedEmail,
  getAccountSession,
  requireAccountSession,
  signOutAccount,
} from "@/lib/account/auth-service";
import { assertSignupConsentsForNewAccount } from "@/lib/account/age-confirmation";
import { deleteAccountData } from "@/lib/account/delete-account.server";
import { resolveAuthenticatedUserId } from "@/lib/account/resolve-authenticated-user";
import {
  hashToken,
  registerUserEmail,
  resetAccountAuthStoreForTests,
} from "@/lib/account/session-store";
import { mintAccountSessionTicket, verifyAccountSessionTicket } from "@/lib/account/session-ticket";
import { requireAdmin } from "@/lib/admin/admin-store.server";
import { CheckoutAuthError, requireAccountSessionFromRequest } from "@/lib/billing/checkout-http";
import { setDbOverrideForTests } from "@/lib/db/client";
import { accountSessions, users } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/lib/db/test-client";

describe("durable session authority", () => {
  let db: TestDb;
  let client: Awaited<ReturnType<typeof createTestDb>>["client"];

  beforeEach(async () => {
    ({ db, client } = await createTestDb());
    setDbOverrideForTests(db);
    resetAccountAuthStoreForTests();
    vi.stubEnv("DATABASE_URL", "postgres://pglite-test/elcamoso");
    vi.stubEnv("ELCAMOSO_ENV", "production");
    vi.stubEnv("ELCAMOSO_ACCOUNT_SESSION_SECRET", "test-session-authority-secret");
  });

  afterEach(async () => {
    setDbOverrideForTests(null);
    resetAccountAuthStoreForTests();
    vi.unstubAllEnvs();
    await client.close();
  });

  async function account(email: string): Promise<string> {
    const [row] = await db.insert(users).values({ email }).returning();
    const id = row!.id;
    registerUserEmail(email, id);
    return id;
  }

  function checkoutRequest(ticket: string): Request {
    return new Request("https://www.elcamoso.com/api/billing/checkout", {
      headers: { cookie: "elcamoso_account_session=" + encodeURIComponent(ticket) },
    });
  }

  it("persists before issuing tickets; a fresh instance can authenticate and logout revokes only one device", async () => {
    const userId = await account("driver@example.com");
    const a = await createSessionFromVerifiedEmail("driver@example.com");
    const b = await createSessionFromVerifiedEmail("driver@example.com");
    const raw = verifyAccountSessionTicket(a.sessionToken)!.token;
    const rows = await db.select().from(accountSessions);
    expect(rows).toHaveLength(2);
    expect(rows.map((x) => x.tokenHash)).toContain(hashToken(raw));

    // Simulate a fresh serverless instance. It cannot rely on the issuer's memory.
    resetAccountAuthStoreForTests();
    expect((await requireAccountSessionFromRequest(checkoutRequest(a.sessionToken))).userId).toBe(
      userId,
    );
    expect(await resolveAuthenticatedUserId(a.sessionToken)).toBe(userId);

    await signOutAccount(a.sessionToken);
    resetAccountAuthStoreForTests();
    expect(await getAccountSession(raw)).toBeNull();
    expect(await getAccountSession(a.sessionToken)).toBeNull();
    await expect(
      requireAccountSessionFromRequest(checkoutRequest(a.sessionToken)),
    ).rejects.toBeInstanceOf(CheckoutAuthError);
    await expect(resolveAuthenticatedUserId(a.sessionToken)).rejects.toThrow(
      "Authentication required",
    );
    expect((await requireAccountSession(b.sessionToken)).userId).toBe(userId);
    expect(
      (
        await db
          .select()
          .from(accountSessions)
          .where(eq(accountSessions.tokenHash, hashToken(raw)))
      )[0]?.revokedAt,
    ).not.toBeNull();
  });

  it("does not revive orphaned, expired or mismatched signed tickets", async () => {
    const userId = await account("driver@example.com");
    const a = await createSessionFromVerifiedEmail("driver@example.com");
    const signed = verifyAccountSessionTicket(a.sessionToken)!;
    const orphan = mintAccountSessionTicket({ ...signed, token: "never-registered-token" });
    const mismatch = mintAccountSessionTicket({ ...signed, email: "other@example.com" });
    expect(await getAccountSession(orphan)).toBeNull();
    expect(await getAccountSession(mismatch)).toBeNull();

    await db
      .update(accountSessions)
      .set({ expiresAt: new Date(0) })
      .where(eq(accountSessions.tokenHash, hashToken(signed.token)));
    expect(await getAccountSession(a.sessionToken)).toBeNull();
    expect(await getAccountSession(signed.token)).toBeNull();

    // An account deleted outside the normal workflow still loses access to old sessions.
    const stillSigned = await createSessionFromVerifiedEmail("driver@example.com");
    await db.delete(users).where(eq(users.id, userId));
    // The issuing instance still has its former alias; it must not treat a deleted
    // account as an existing signup.
    await expect(assertSignupConsentsForNewAccount("driver@example.com", {})).rejects.toThrow(
      /at least 16/,
    );
    resetAccountAuthStoreForTests();
    expect(await getAccountSession(stillSigned.sessionToken)).toBeNull();
    await account("driver@example.com");
    expect(await getAccountSession(stillSigned.sessionToken)).toBeNull();
  });

  it("deletion erases every session, survives a new instance and does not affect another account", async () => {
    const id = await account("pat@gmail.com");
    const a = await createSessionFromVerifiedEmail("pat@gmail.com");
    const b = await createSessionFromVerifiedEmail("pat@googlemail.com");
    await account("other@example.com");
    const other = await createSessionFromVerifiedEmail("other@example.com");
    const result = await deleteAccountData({ userId: id, sessionEmail: a.email });
    expect(result).toEqual({ ok: true });
    resetAccountAuthStoreForTests();
    expect(await getAccountSession(a.sessionToken)).toBeNull();
    expect(await getAccountSession(b.sessionToken)).toBeNull();
    expect(await getAccountSession(other.sessionToken)).not.toBeNull();
    expect((await db.select().from(accountSessions)).map((row) => row.email)).toEqual([
      "other@example.com",
    ]);
    const recreated = await account("pat@gmail.com");
    expect(recreated).not.toBe(id);
    expect(await getAccountSession(a.sessionToken)).toBeNull();
  });

  it("fails closed on database failure even for allowlisted admins, and cannot falsely succeed at logout", async () => {
    await account("george.m.neacsu@gmail.com");
    const admin = await createSessionFromVerifiedEmail("george.m.neacsu@gmail.com");
    expect(await requireAdmin(admin.sessionToken)).toMatchObject({
      email: "george.m.neacsu@gmail.com",
    });
    const fail = () => {
      throw new Error("database unavailable");
    };
    setDbOverrideForTests({ select: fail, update: fail, transaction: fail });
    expect(await getAccountSession(admin.sessionToken)).toBeNull();
    await expect(requireAdmin(admin.sessionToken)).rejects.toMatchObject({ status: 401 });
    await expect(signOutAccount(admin.sessionToken)).rejects.toThrow("database unavailable");
    await expect(createSessionFromVerifiedEmail("george.m.neacsu@gmail.com")).rejects.toThrow(
      "database unavailable",
    );
  });
});
