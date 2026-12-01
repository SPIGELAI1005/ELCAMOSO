import type { SoundEngine as SoundEngineCtor } from "@/lib/sound/engine";

type EngineModule = typeof import("@/lib/sound/engine");

let loading: Promise<EngineModule> | null = null;
let loaded: EngineModule | null = null;

/**
 * Start fetching the sound-engine chunk without constructing it.
 * Call this when Drive / Sounds / Start Drive mounts so a later user gesture
 * is not blocked on the download. Marketing pages should not import the engine
 * statically (that would modulepreload a large chunk on the homepage).
 */
export function prefetchSoundEngine(): Promise<EngineModule> {
  if (loaded) return Promise.resolve(loaded);
  loading ??= import("@/lib/sound/engine").then((mod) => {
    loaded = mod;
    return mod;
  });
  return loading;
}

export async function loadSoundEngine(): Promise<typeof SoundEngineCtor> {
  const mod = await prefetchSoundEngine();
  return mod.SoundEngine;
}
