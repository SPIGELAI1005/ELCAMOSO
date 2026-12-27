import { beforeEach, describe, expect, it } from "vitest";

import {
  accountDeletionBlock,
  ACTIVE_SUBSCRIPTION_BLOCKS_DELETE,
  deleteAccountData,
  exportAccountData,
} from "@/lib/account/delete-account.server";
import { createSessionFromVerifiedEmail, getAccountSession } from "@/lib/account/auth-service";
import { resetAccountAuthStoreForTests } from "@/lib/account/session-store";
import {
  resetSubscriptionStoreForTests,
  setSubscriptionForUser,
} from "@/lib/billing/subscription-store";
import { deleteCloud, readCloud, upsertCloud } from "@/lib/cloud/store";

const USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

describe("account deletion and export", () => {
  beforeEach(() => {
    resetAccountAuthStoreForTests();
    resetSubscriptionStoreForTests();
    deleteCloud(USER);
  });

  it("blocks delete while a recurring subscription is active", () => {
    const record = {
      userId: USER,
      plan: "DRIVE_PLUS" as const,
      status: "active" as const,
      interval: "month" as const,
      lifetime: false,
    };
    expect(accountDeletionBlock(record)).toBe("active_subscription");
  });

  it("allows delete for a lifetime-only purchase", () => {
    const record = {
      userId: USER,
      plan: "DRIVE_PLUS" as const,
      status: "active" as const,
      interval: null,
      lifetime: true,
    };
    expect(accountDeletionBlock(record)).toBeNull();
  });

  it("exports account email and plan, then deletes garage and signs out", async () => {
    const session = await createSessionFromVerifiedEmail("pat@example.com");
    const otherDevice = await createSessionFromVerifiedEmail("pat@example.com");
    upsertCloud({ accountId: session.userId, updatedAt: Date.now(), settings: { language: "en" } });
    setSubscriptionForUser({
      userId: session.userId,
      plan: "FREE",
      status: "free",
      interval: null,
    });
    const exported = await exportAccountData({ userId: session.userId, email: session.email });
    expect(exported.email).toBe("pat@example.com");
    expect(exported.subscription?.plan).toBe("FREE");

    const deleted = await deleteAccountData({
      userId: session.userId,
      sessionEmail: session.email,
    });
    expect(deleted).toEqual({ ok: true });
    expect(readCloud(session.userId)).toBeNull();
    expect(await getAccountSession(session.sessionToken)).toBeNull();
    expect(await getAccountSession(otherDevice.sessionToken)).toBeNull();
    const newAccount = await createSessionFromVerifiedEmail("pat@example.com");
    expect(newAccount.userId).not.toBe(session.userId);
    expect(await getAccountSession(otherDevice.sessionToken)).toBeNull();
  });

  it("returns a cancel pointer instead of deleting an active subscriber", async () => {
    const session = await createSessionFromVerifiedEmail("sub@example.com");
    setSubscriptionForUser({
      userId: session.userId,
      plan: "DRIVE_PLUS",
      status: "active",
      interval: "year",
    });
    const deleted = await deleteAccountData({
      userId: session.userId,
      sessionEmail: session.email,
    });
    expect(deleted.ok).toBe(false);
    if (!deleted.ok) {
      expect(deleted.reason).toBe("active_subscription");
      expect(deleted.message).toBe(ACTIVE_SUBSCRIPTION_BLOCKS_DELETE);
    }
    expect((await getAccountSession(session.sessionToken))?.email).toBe("sub@example.com");
  });
});
