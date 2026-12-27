/** Device-local listening history. No timestamps, location, account ID or cloud sync. */
export const RECENT_SOUNDS_KEY = "elcamoso.recent-sounds.v1";
export const RECENT_SOUNDS_EVENT = "elcamoso:recent-sounds";
const LIMIT = 12;

export function sanitizeRecentSounds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(
      value.filter(
        (id): id is string => typeof id === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(id),
      ),
    ),
  ].slice(0, LIMIT);
}

export function readRecentSounds(): string[] {
  try {
    if (typeof window === "undefined") return [];
    return sanitizeRecentSounds(JSON.parse(window.localStorage.getItem(RECENT_SOUNDS_KEY) ?? "[]"));
  } catch {
    return [];
  }
}

export function recordRecentSound(id: string) {
  try {
    if (typeof window === "undefined") return;
    const previous = readRecentSounds();
    const next = sanitizeRecentSounds([id, ...previous]);
    if (JSON.stringify(previous) === JSON.stringify(next)) return;
    window.localStorage.setItem(RECENT_SOUNDS_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(RECENT_SOUNDS_EVENT));
  } catch {
    // Listening must work even when storage is denied or full.
  }
}

export function clearRecentSounds() {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(RECENT_SOUNDS_KEY);
    window.dispatchEvent(new Event(RECENT_SOUNDS_EVENT));
  } catch {
    // Device storage is optional.
  }
}

export type DiscoveryCollection = "all" | "favorites" | "recent" | "recommended" | "updated";
// Recently refined in the December 17–18 releases (not newly invented sounds).
export const RECENTLY_UPDATED = ["snowmobile", "american-muscle-v8", "santa-sleigh"] as const;
// Editorial, diverse, playable recommendations. Never infer a user's location or identity.
const EDITORIAL = [
  "racing-v10",
  "gt-v8",
  "steam-train",
  "space-ship",
  "open-wind",
  "dracula-carriage",
];

export function discoveryProfiles<T extends { id: string; category: string }>(
  collection: DiscoveryCollection,
  visible: readonly T[],
  favorites: readonly string[],
  recent: readonly string[],
  canDrive: (id: string) => boolean,
): T[] {
  if (collection === "all") return [...visible];
  const byId = new Map(visible.map((profile) => [profile.id, profile]));
  const ids =
    collection === "favorites"
      ? favorites
      : collection === "recent"
        ? recent
        : collection === "updated"
          ? RECENTLY_UPDATED
          : [...EDITORIAL, ...visible.map((p) => p.id)].filter(canDrive);
  return [...new Set(ids)]
    .flatMap((id) => {
      const profile = byId.get(id);
      return profile ? [profile] : [];
    })
    .slice(0, collection === "recommended" ? 6 : undefined);
}
