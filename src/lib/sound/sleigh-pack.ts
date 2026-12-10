/**
 * Shared helpers for the Santa Christmas Sleigh one-shot / loop packs (sleigh-v2): one small mono
 * m4a per pack, decoded once, then cut into short pre-decoded AudioBuffers (or looped by seconds).
 * Every clip has silence around it, so the AAC priming (1024 samples) cannot click.
 */
import { fetchBytesWithRetry } from "@/lib/sound/fetch-bytes";

export const SLEIGH_PACK_SAMPLE_RATE = 48000;
const AAC_DELAY = 1024;
const cache = new Map<string, Promise<ArrayBuffer>>();

export interface PackClip {
  start: number;
  end: number;
}

export async function fetchPackBytes(url: string, label: string): Promise<ArrayBuffer> {
  let p = cache.get(url);
  if (!p) {
    p = fetchBytesWithRetry(url, label);
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return p;
}

/** Seconds of AAC priming a decoder left at the head (0 when it applied the edit list). */
export function primingSeconds(pack: AudioBuffer, sourceSamples: number): number {
  const scale = pack.sampleRate / SLEIGH_PACK_SAMPLE_RATE;
  return pack.length >= Math.round((sourceSamples + AAC_DELAY) * scale)
    ? AAC_DELAY / SLEIGH_PACK_SAMPLE_RATE
    : 0;
}

/** Cut the decoded pack into one mono AudioBuffer per clip. */
export function sliceClips(
  ctx: BaseAudioContext,
  pack: AudioBuffer,
  clips: readonly PackClip[],
  sourceSamples: number,
): AudioBuffer[] {
  const sr = pack.sampleRate;
  const off = primingSeconds(pack, sourceSamples);
  const src = pack.getChannelData(0);
  return clips.map((c) => {
    const a = Math.max(0, Math.round((c.start + off) * sr));
    const b = Math.min(src.length, Math.round((c.end + off) * sr));
    const buf = ctx.createBuffer(1, Math.max(1, b - a), sr);
    buf.copyToChannel(src.slice(a, b), 0);
    return buf;
  });
}

/** Mix levels into the cabin bus, set from stem renders: jingles ~+2..+5 dB over the bed while they ring, song ~6 dB under the bed. Mutable so the preview script can render stems alone. */
export const SLEIGH_LEVELS = { jingles: 0.4, song: 0.13 };
