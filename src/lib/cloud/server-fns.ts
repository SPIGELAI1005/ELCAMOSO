import { createServerFn } from "@tanstack/react-start";
import { loadShare, saveShare } from "@/lib/telemetry/store";
import { parseCloudAiPrompt, parseCloudAiCoach } from "@/lib/cloud/ai-contract";
import type { CustomSound } from "@/lib/drive/settings";

// Compatibility for older clients: never store or return their settings payload.
// The former process-local Map was not durable; a real account backup requires
// a separately reviewed persistence and conflict-resolution contract.
export const syncGarageFn = createServerFn({ method: "POST" })
  .inputValidator((_data: unknown) => null)
  .handler(() => null);

export const loadGarageFn = createServerFn({ method: "POST" })
  .inputValidator((_data: unknown) => null)
  .handler(() => null);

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
