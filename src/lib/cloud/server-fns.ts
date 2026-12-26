import { createServerFn } from "@tanstack/react-start";
import { loadGarageBoundToSession, syncGarageBoundToSession } from "@/lib/cloud/garage-access";
import type { CloudDocument } from "@/lib/cloud/store";
import { loadShare, saveShare } from "@/lib/telemetry/store";
import { parseCloudAiPrompt, parseCloudAiCoach } from "@/lib/cloud/ai-contract";
import type { CustomSound } from "@/lib/drive/settings";

async function sessionGarageUserId(): Promise<string | null> {
  const { getAccountSession, resolveSessionUserId } = await import("@/lib/account/auth-service");
  const { tryResolveRequestSessionToken } = await import("@/lib/account/session-cookies.server");
  const token = tryResolveRequestSessionToken(null);
  if (!token) return null;
  const session = await getAccountSession(token);
  if (!session) return null;
  return resolveSessionUserId(session);
}

export const syncGarageFn = createServerFn({ method: "POST" })
  .inputValidator((data: CloudDocument) => data)
  .handler(async ({ data }) => {
    const userId = await sessionGarageUserId();
    // Unauthenticated: safe no-op. Ignore client accountId even when signed in.
    return syncGarageBoundToSession(userId, data);
  });

export const loadGarageFn = createServerFn({ method: "POST" })
  .inputValidator((data: { accountId: string }) => data)
  .handler(async ({ data }) => {
    const userId = await sessionGarageUserId();
    return loadGarageBoundToSession(userId, data.accountId);
  });

export const findSoundFn = createServerFn({ method: "POST" })
  .inputValidator(parseCloudAiPrompt)
  .handler(async ({ data }) => {
    let isAdmin = false;
    try {
      const { tryResolveRequestSessionToken } =
        await import("@/lib/account/session-cookies.server");
      const { requireAdmin } = await import("@/lib/admin/admin-store.server");
      await requireAdmin(tryResolveRequestSessionToken(null));
      isAdmin = true;
    } catch {
      isAdmin = false;
    }
    const { findSoundAssisted } = await import("@/lib/cloud/ai-assistance.server");
    return findSoundAssisted(data, isAdmin);
  });

export const promptToSoundFn = createServerFn({ method: "POST" })
  .inputValidator(parseCloudAiPrompt)
  .handler(async ({ data }) => {
    const { makeRecipeAssisted } = await import("@/lib/cloud/ai-assistance.server");
    return makeRecipeAssisted(data);
  });

export const driveCoachFn = createServerFn({ method: "POST" })
  .inputValidator(parseCloudAiCoach)
  .handler(async ({ data }) => {
    const { coachAssisted } = await import("@/lib/cloud/ai-assistance.server");
    return coachAssisted(data);
  });

export { ingestTelemetryFn } from "@/lib/cloud/telemetry-server-fn";

export const createShareFn = createServerFn({ method: "POST" })
  .inputValidator((data: { sound: CustomSound }) => data)
  .handler(({ data }) => ({ code: saveShare(data.sound) }));

export const loadShareFn = createServerFn({ method: "POST" })
  .inputValidator((data: { code: string }) => data)
  .handler(({ data }) => loadShare(data.code));
