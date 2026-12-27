import { eq, or, sql } from "drizzle-orm";
import { emailLookupAliases } from "@/lib/account/canonical-email";
import { sqlLowerEmailIn } from "@/lib/account/email-sql";

import { deleteCloud } from "@/lib/cloud/store";
import { hasAccountsDb } from "@/lib/accounts/accounts.server";
import { markAccountDeleted } from "@/lib/account/session-store";
import { hydrateUserBillingState } from "@/lib/billing/durable-state.server";
import { hasActiveLifetimeGrant } from "@/lib/billing/lifetime-store";
import { getSubscriptionForUser, type UserSubscriptionRecord } from "@/lib/billing/subscription-store";
import { getDb } from "@/lib/db/client";
import {
  accountSessions,
  driveSpecialUsage,
  founderSoundPicks,
  smilesCards,
  users,
} from "@/lib/db/schema";

export const ACTIVE_SUBSCRIPTION_BLOCKS_DELETE =
  "An active or past-due subscription must be cancelled first. Use Cancel contract, then delete your data.";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type AccountDeletionBlockReason = "active_subscription";

export interface AccountExport {
  exportedAt: string;
  userId: string;
  email: string | null;
  subscription: {
    plan: string;
    status: string;
    interval: string | null;
    lifetime: boolean;
    cancelAtPeriodEnd?: boolean;
    currentPeriodEnd?: string | null;
  } | null;
  founderSoundPicks: { soundId: string; pickedAt: string | null }[];
}

function recurringBillingBlocksDeletion(record: UserSubscriptionRecord | null): boolean {
  if (!record) return false;
  if (record.lifetime) return false;
  return (
    record.status === "active" ||
    record.status === "trialing" ||
    record.status === "past_due" ||
    record.status === "paused"
  );
}

export async function loadAccountBillingForDeletion(userId: string): Promise<UserSubscriptionRecord | null> {
  if (hasAccountsDb()) {
    try {
      await hydrateUserBillingState(userId);
    } catch (error) {
      console.error(
        "[elcamoso] Could not hydrate billing before account delete/export",
        error instanceof Error ? error.message : error,
      );
    }
  }
  return getSubscriptionForUser(userId);
}

export function accountDeletionBlock(
  record: UserSubscriptionRecord | null,
): AccountDeletionBlockReason | null {
  return recurringBillingBlocksDeletion(record) ? "active_subscription" : null;
}

async function loadFounderPicks(userId: string): Promise<AccountExport["founderSoundPicks"]> {
  if (!hasAccountsDb() || !UUID_RE.test(userId)) return [];
  try {
    const db = getDb();
    const rows = await db
      .select({
        soundId: founderSoundPicks.soundId,
        pickedAt: founderSoundPicks.pickedAt,
      })
      .from(founderSoundPicks)
      .where(eq(founderSoundPicks.accountId, userId));
    return rows.map((row) => ({
      soundId: row.soundId,
      pickedAt: row.pickedAt ? row.pickedAt.toISOString() : null,
    }));
  } catch {
    return [];
  }
}

export async function exportAccountData(input: {
  userId: string;
  email: string | null;
}): Promise<AccountExport> {
  const subscription = await loadAccountBillingForDeletion(input.userId);
  const picks = await loadFounderPicks(input.userId);
  return {
    exportedAt: new Date().toISOString(),
    userId: input.userId,
    email: input.email,
    subscription: subscription
      ? {
          plan: subscription.plan,
          status: subscription.status,
          interval: subscription.interval,
          lifetime: Boolean(subscription.lifetime || hasActiveLifetimeGrant(input.userId)),
          ...(subscription.cancelAtPeriodEnd != null
            ? { cancelAtPeriodEnd: subscription.cancelAtPeriodEnd }
            : {}),
          currentPeriodEnd: subscription.currentPeriodEnd
            ? subscription.currentPeriodEnd.toISOString()
            : null,
        }
      : null,
    founderSoundPicks: picks,
  };
}

export async function deleteAccountData(input: {
  userId: string;
  sessionEmail: string;
}): Promise<
  | { ok: true }
  | { ok: false; reason: AccountDeletionBlockReason; message: string }
> {
  if (hasAccountsDb() && !(await hydrateUserBillingState(input.userId, { force: true }))) {
    throw new Error("Could not verify the billing state. Please try again.");
  }
  const subscription = await loadAccountBillingForDeletion(input.userId);
  const block = accountDeletionBlock(subscription);
  if (block) {
    return { ok: false, reason: block, message: ACTIVE_SUBSCRIPTION_BLOCKS_DELETE };
  }

  if (hasAccountsDb() && UUID_RE.test(input.userId)) {
    const db = getDb();
    await db.transaction(async (tx) => {
      // Serialize against session issuance. The exact live account is checked on every auth read.
      await tx.select({ id: users.id }).from(users).where(eq(users.id, input.userId)).for("update");
      // Remove all matching sessions (also canonical gmail/googlemail aliases), including
      // revoked rows containing personal data. Absent rows cannot be resurrected by tickets.
      await tx
        .delete(accountSessions)
        .where(
          or(
            eq(accountSessions.userId, input.userId),
            sqlLowerEmailIn(accountSessions.email, emailLookupAliases(input.sessionEmail)),
          ),
        );
      // Tables without a proven ON DELETE CASCADE still need an explicit wipe.
      try {
        await tx.delete(smilesCards).where(eq(smilesCards.userId, input.userId));
        await tx.delete(founderSoundPicks).where(eq(founderSoundPicks.accountId, input.userId));
        await tx.delete(driveSpecialUsage).where(eq(driveSpecialUsage.accountId, input.userId));
      } catch {
        /* table may not exist in older test DBs */
      }
      try {
        await tx.execute(sql`delete from smile_ledger where user_id = ${input.userId}`);
      } catch {
        /* optional ledger */
      }
      await tx.delete(users).where(eq(users.id, input.userId));
    });
  }

  deleteCloud(input.userId);
  markAccountDeleted(input.userId);
  return { ok: true };
}
