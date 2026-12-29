/**
 * Drive / hero stills keyed by sound profile id.
 * Assets live at `/hero/sound-profiles/{profileId}.png`, synced from
 * `Images cars_elcamoso/Cars No Branding` via `scripts/sync-profile-hero-images.py`.
 */
const PROFILE_IDS_WITH_HERO = [
  "gt-v8",
  "racing-v10",
  "f1-v10",
  "cyber-pulse",
  "race-car",
  "rally-car",
  "space-ship",
  "ufo",
  "speed-boat",
  "cruise-ship",
  "santa-sleigh",
  "romanian-85-carriage",
  "laughing-machine",
  "farting-car",
  "steam-train",
  "kazoo-kart",
  "turbine-jet",
  "helicopter",
  "private-jet",
  "wiesn-tractor",
  "open-wind",
  "storm-glider",
  "flat-six-sport",
  "american-muscle-v8",
  "turbo-inline-6",
  "electric-hypercar",
  "formula-electric",
  "neon-drive",
  "maglev-train",
  "high-speed-train",
  "submarine",
  "motorcycle-superbike",
  "big-twin",
  "snowmobile",
  "tank",
  "construction-monster",
  "horse-gallop",
  "dragon",
  "thunder-beast",
  "retro-arcade",
  "deep-bass-pulse",
  "zen-drive",
  "heartbeat",
  "rocket-car",
  "time-machine",
  "time-machine-classic",
  "rain-drive",
  "ocean-drive",
  "wild-west-carriage",
  "dracula-carriage",
  "jet-ski",
  "synthwave-drive",
  "world-cyber-city",
  "world-space-drive",
  "world-storm-run",
  "symphony-cinematic-rock",
  "symphony-motion-orchestra",
  "symphony-neon-run",
  "fusion-road-anthem",
  "fusion-mechanical-symphony",
  "fusion-midnight-boost",
  "fusion-future-pulse",
  "symphony-latino-fiesta",
  "symphony-piano-flow",
  "symphony-jazz-cruise",
  "symphony-viral-mix",
  "traby",
  "bollywood-rickshaw",
  "classic-vespa",
  "caravan-carriage",
  "santa-christmas-sleigh",
  "ge-squared",
  "ge-squared-90",
  "police-patrol",
] as const;

const PROFILE_HERO_SET = new Set<string>(PROFILE_IDS_WITH_HERO);

const HERO_BASE = "/hero/sound-profiles";

/**
 * Profiles that reuse a curated still at a path other than
 * `/hero/sound-profiles/{profileId}.png` (same file, no duplicate asset).
 * Midnight Dark Rave (`fusion-midnight-boost`) uses the Drive the Music
 * genre still for `darkrave`, not Motion Orchestra's profile still.
 */
const PROFILE_HERO_SRC_OVERRIDES: Record<string, string> = {
  "fusion-midnight-boost": "/hero/genres/darkrave.png",
  "time-machine-classic": "/hero/sound-profiles/time-machine.png",
};

/** Resolve a still for a sound profile, or null when none is curated. */
export function profileHeroImageSrc(profileId: string | null | undefined): string | null {
  if (!profileId || !PROFILE_HERO_SET.has(profileId)) return null;
  return PROFILE_HERO_SRC_OVERRIDES[profileId] ?? `${HERO_BASE}/${profileId}.png`;
}

const PROFILE_HERO_ALT_LABEL: Record<string, string> = {
  "symphony-viral-mix": "Viral Epic Party",
};

/** Accessible / SEO-friendly alt for a curated hero still. */
export function profileHeroImageAlt(profileId: string): string {
  const label =
    PROFILE_HERO_ALT_LABEL[profileId] ??
    profileId
      .replace(/^(world|symphony|fusion)-/, "")
      .replace(/-/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
  return `ELCAMOSO ${label} sound experience - turn motion into sound`;
}

/** Curated stills for the landing hero slideshow (subset, profile-id paths). */
export const HERO_SOUND_SLIDESHOW_IDS = [
  "rocket-car",
  "american-muscle-v8",
  "dragon",
  "time-machine",
  "gt-v8",
  "flat-six-sport",
  "romanian-85-carriage",
  "cyber-pulse",
  "horse-gallop",
  "racing-v10",
  "tank",
  "world-cyber-city",
  "submarine",
  "thunder-beast",
  "ufo",
  "zen-drive",
  "turbine-jet",
  "space-ship",
  "steam-train",
  "motorcycle-superbike",
  "maglev-train",
  "heartbeat",
  "open-wind",
  "santa-sleigh",
  "world-space-drive",
  "kazoo-kart",
  "farting-car",
  "big-twin",
] as const;

/** Music genres with a curated car still at `/hero/genres/{genre}.png`. */
export const GENRE_IDS_WITH_HERO = [
  "classic",
  "house",
  "rock",
  "pop",
  "metal",
  "hiphop",
  "country",
  "waltz",
  "latino",
  "gothic",
  "electro",
  "anthem",
  "darkrave",
  "pianoflow",
  "jazz",
] as const;

const GENRE_HERO_SET = new Set<string>(GENRE_IDS_WITH_HERO);

/** Resolve the car still for a music genre, or null when none is curated. */
export function genreHeroImageSrc(genre: string | null | undefined): string | null {
  if (!genre || !GENRE_HERO_SET.has(genre)) return null;
  return `/hero/genres/${genre}.png`;
}

/** Music profiles that always keep their own still, even when a genre is picked. */
const DEDICATED_HERO_PROFILES = new Set(["symphony-cinematic-rock"]);

/**
 * Genre still shown behind a Drive music profile instead of its own still, or null.
 * Signature-genre profiles, dedicated stills, and the "auto" choice keep their own still.
 */
export function driveGenreBackdropSrc(
  profileId: string | null | undefined,
  choice: string,
  hasSignature: (id: string) => boolean,
): string | null {
  if (!profileId?.startsWith("symphony-") || hasSignature(profileId) || choice === "auto")
    return null;
  if (DEDICATED_HERO_PROFILES.has(profileId)) return null;
  return genreHeroImageSrc(choice);
}

/** All curated hero stills are this size. Optimized variants keep the same pixels (no crop). */
export const HERO_IMAGE_WIDTH = 1672;
export const HERO_IMAGE_HEIGHT = 941;

/** Directory version for immutable cached WebP/AVIF copies. PNG URLs stay unchanged. */
export const HERO_OPT_VERSION = "v1";

export interface HeroOptimizedSources {
  png: string;
  webp: string;
  avif: string;
  width: number;
  height: number;
}

/**
 * Map a canonical `/hero/....png` URL to versioned WebP/AVIF siblings.
 * Does not change which file a profile uses; PNG fallback stays at the same URL.
 */
export function heroOptimizedSources(
  pngSrc: string | null | undefined,
): HeroOptimizedSources | null {
  if (!pngSrc || !pngSrc.startsWith("/hero/") || !pngSrc.endsWith(".png")) return null;
  if (pngSrc.startsWith("/hero/opt/")) return null;
  const rest = pngSrc.slice("/hero/".length, -".png".length);
  const base = `/hero/opt/${HERO_OPT_VERSION}/${rest}`;
  return {
    png: pngSrc,
    webp: `${base}.webp`,
    avif: `${base}.avif`,
    width: HERO_IMAGE_WIDTH,
    height: HERO_IMAGE_HEIGHT,
  };
}
