import type { SoundAssetDescriptor } from "@/lib/sound-assets/types";
import privateCatalog from "./private-catalog.json";

/** Bump when catalog entries or signing policy changes. */
export const SOUND_ASSET_MANIFEST_VERSION = 1;

/** Default signed URL lifetime (30 minutes). */
export const DEFAULT_SIGNED_URL_TTL_MS = 30 * 60 * 1000;

/**
 * Registered sound files. Empty until signed private delivery is migrated.
 * Never place bytes listed in the signed catalog under public/. The same JSON
 * is validated by scripts/check-public-audio.mjs, including rights and byte ID.
 * Keep evidence references public-safe; never include private credentials.
 */
export const SOUND_ASSET_CATALOG: readonly SoundAssetDescriptor[] = (
  privateCatalog.assets as readonly (SoundAssetDescriptor & {
    sha256: string;
    byteLength: number;
  })[]
).map((asset) => ({
  id: asset.id,
  path: asset.path,
  tier: asset.tier,
  contentType: asset.contentType,
  sha256: asset.sha256,
  byteLength: asset.byteLength,
  ...(asset.personality !== undefined ? { personality: asset.personality } : {}),
  ...(asset.event !== undefined ? { event: asset.event } : {}),
}));

export function isSoundAssetCatalogEmpty(): boolean {
  return SOUND_ASSET_CATALOG.length === 0;
}

export function findSoundAssetByPath(path: string): SoundAssetDescriptor | undefined {
  return SOUND_ASSET_CATALOG.find((asset) => asset.path === path);
}

export function filterSoundAssetCatalog(
  catalog: readonly SoundAssetDescriptor[],
  input: {
    hasPremiumAccess: boolean;
    personality?: string;
  },
): SoundAssetDescriptor[] {
  return catalog.filter((asset) => {
    if (asset.tier === "drive_plus" && !input.hasPremiumAccess) return false;
    if (input.personality && asset.personality !== input.personality) return false;
    return true;
  });
}
