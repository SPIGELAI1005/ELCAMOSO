import { createServerFn } from "@tanstack/react-start";

import { resolveRewardAudience } from "./audience";
import { isRewardsEnabled } from "./flag";
import {
  claimSoundSpin,
  getAccountRewardExtras,
  getClaimForAccount,
  getSoundSpinStatus,
} from "./service";

export const getRewardsPublicFlagFn = createServerFn({ method: "GET" }).handler(() => ({
  rewardsEnabled: isRewardsEnabled(),
}));

export const getSoundSpinStatusFn = createServerFn({ method: "POST" })
  .inputValidator((data: { sessionToken?: string | null }) => data)
  .handler(async ({ data }) => {
    const { getAccountSession } = await import("@/lib/account/auth-service");
    const { tryResolveRequestSessionToken } = await import("@/lib/account/session-cookies.server");
    const token = tryResolveRequestSessionToken(data.sessionToken);
    const session = token ? await getAccountSession(token) : null;
    const accountId = session?.userId ?? null;
    if (accountId) {
      const { hydrateUserBillingState } = await import("@/lib/billing/durable-state.server");
      await hydrateUserBillingState(accountId);
    }
    const audience = accountId ? resolveRewardAudience(accountId) : null;
    const status = getSoundSpinStatus({ accountId, audience });
    const extras = accountId ? getAccountRewardExtras(accountId) : null;
    return {
      authenticated: Boolean(session),
      email: session?.email ?? null,
      status,
      extras,
    };
  });

export const claimSoundSpinFn = createServerFn({ method: "POST" })
  .inputValidator((data: { sessionToken?: string | null; idempotencyKey: string }) => data)
  .handler(async ({ data }) => {
    const { resolveAuthenticatedUserId } = await import("@/lib/account/resolve-authenticated-user");
    const { tryResolveRequestSessionToken } = await import("@/lib/account/session-cookies.server");
    const accountId = await resolveAuthenticatedUserId(
      tryResolveRequestSessionToken(data.sessionToken),
    );
    const { hydrateUserBillingState, persistEntitlementGrantsForAccount } = await import(
      "@/lib/billing/durable-state.server"
    );
    await hydrateUserBillingState(accountId, { force: true });
    const audience = resolveRewardAudience(accountId);
    const result = claimSoundSpin({
      accountId,
      audience,
      idempotencyKey: data.idempotencyKey,
    });
    // Durable write-through of reward unlocks (no-op without DATABASE_URL).
    await persistEntitlementGrantsForAccount(accountId);
    return result;
  });

/** Scoped read — returns null when claim is missing or belongs to another account. */
export const getSoundSpinClaimFn = createServerFn({ method: "POST" })
  .inputValidator((data: { sessionToken?: string | null; claimId: string }) => data)
  .handler(async ({ data }) => {
    const { resolveAuthenticatedUserId } = await import("@/lib/account/resolve-authenticated-user");
    const { tryResolveRequestSessionToken } = await import("@/lib/account/session-cookies.server");
    const accountId = await resolveAuthenticatedUserId(
      tryResolveRequestSessionToken(data.sessionToken),
    );
    return { claim: getClaimForAccount(accountId, data.claimId) };
  });
