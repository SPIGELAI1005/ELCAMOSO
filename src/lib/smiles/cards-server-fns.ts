import { createServerFn } from "@tanstack/react-start";

import { validateCardInput } from "./cards-input";

const UUID_RE = /^[0-9a-f-]{36}$/i;

async function currentUserId(): Promise<string | null> {
  const { getAccountSession, resolveSessionUserId } = await import("@/lib/account/auth-service");
  const { tryResolveRequestSessionToken } = await import("@/lib/account/session-cookies.server");
  const token = tryResolveRequestSessionToken(null);
  if (!token) return null;
  const session = await getAccountSession(token);
  if (!session) return null;
  return resolveSessionUserId(session);
}

async function requestCountry(): Promise<string | null> {
  try {
    const { getRequestHeader } = await import("@tanstack/react-start/server");
    const c = getRequestHeader("x-vercel-ip-country");
    return c && /^[A-Z]{2}$/.test(c) ? c : null;
  } catch {
    return null;
  }
}

async function requireUser(): Promise<string> {
  const id = await currentUserId();
  if (!id) throw new Error("Authentication required");
  return id;
}

/** `cloud: false` means guest or no DB: the client uses localStorage. */
export const listSmilesCardsFn = createServerFn({ method: "POST" }).handler(async () => {
  const { hasCardsDb, listCards } = await import("./cards.server");
  const userId = await currentUserId();
  if (!userId || !hasCardsDb()) return { cloud: false as const, cards: [] };
  return { cloud: true as const, cards: await listCards(userId) };
});

export const saveSmilesCardFn = createServerFn({ method: "POST" })
  .inputValidator(validateCardInput)
  .handler(async ({ data }) => {
    const { hasCardsDb, saveCard } = await import("./cards.server");
    const userId = await currentUserId();
    if (!userId || !hasCardsDb()) return { cloud: false, smiles: null };
    const { consumeSmileWrite } = await import("./write-limit.server");
    if (!(await consumeSmileWrite(userId, "card"))) return { cloud: false, smiles: null };
    const { durationMs, movingMs, completedAt, ...cardData } = data;
    await saveCard(userId, cardData);
    const { awardCard } = await import("./rewards.server");
    // The leaderboard uses a built-in catalog label, never user-entered names.
    const { SOUND_PROFILES } = await import("@/lib/sound/profiles");
    const { isAdminOnlyProfile } = await import("@/lib/sound/admin-only-profiles");
    const sound = isAdminOnlyProfile(data.profileId)
      ? "Private sound"
      : (SOUND_PROFILES.find((p) => p.id === data.profileId)?.name ?? "Custom sound");
    const smiles = await awardCard(userId, {
      journeyId: data.journeyId,
      distanceKm: data.distanceKm,
      sound,
      country: await requestCountry(),
      durationMs,
      movingMs,
      completedAt,
    });
    return { cloud: true, smiles };
  });

export const pinSmilesCardFn = createServerFn({ method: "POST" })
  .inputValidator((data: { id: string; pinned: boolean }) => {
    if (!UUID_RE.test(data.id)) throw new Error("Bad id");
    return { id: data.id, pinned: Boolean(data.pinned) };
  })
  .handler(async ({ data }) => {
    const { setPinned } = await import("./cards.server");
    return setPinned(await requireUser(), data.id, data.pinned);
  });

export const deleteSmilesCardFn = createServerFn({ method: "POST" })
  .inputValidator((data: { id: string }) => {
    if (!UUID_RE.test(data.id)) throw new Error("Bad id");
    return data;
  })
  .handler(async ({ data }) => {
    const { deleteCard } = await import("./cards.server");
    await deleteCard(await requireUser(), data.id);
    return { ok: true };
  });
