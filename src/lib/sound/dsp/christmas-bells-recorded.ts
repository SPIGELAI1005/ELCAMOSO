/**
 * Santa V8 Sleigh: recorded Christmas bells as occasional random accents on top of the
 * unchanged American Muscle V8 and the existing (synthesised) warm sleigh bells + chime.
 *
 * - Seven short pre-decoded mono one-shots from free recordings (CC0 / public domain, see
 *   CHRISTMAS_BELL_CREDITS): 4 tubular/hand-bell chimes, 2 church-bell strikes, 1 hand bell.
 * - Random gaps of 6-15 s (first bell after 3-6 s), never tied to speed or pull-away.
 * - Each bell: random sample (no immediate repeat), slight random pitch (+/-3 %) and volume
 *   (+/-1.5 dB).
 * - Light by design: one BufferSource + one GainNode per bell, one shared output gain, no
 *   filters or effects, at most XMAS_BELLS_MAX_VOICES bells sounding at once.
 * - Own seeded random stream, so the engine's and the existing bells' random draws are unchanged.
 * Only used by the Santa V8 Sleigh alias (overlay "sleigh-bells"); Santa Christmas Sleigh is untouched.
 */
import type { DriveState } from "@/lib/drive/model";
import { fetchBytesWithRetry } from "@/lib/sound/fetch-bytes";
import type { RecordedCredit } from "@/lib/sound/realism/v2/recorded-loops";
import { bellRandom } from "@/lib/sound/dsp/sleigh-bells-overlay";

const BASE = "/sample-packs/recorded/xmas-bells-v1";
export const XMAS_BELL_URLS = [
  `${BASE}/chime_a.m4a`,
  `${BASE}/chime_b.m4a`,
  `${BASE}/chime_c.m4a`,
  `${BASE}/chime_d.m4a`,
  `${BASE}/church_a.m4a`,
  `${BASE}/church_b.m4a`,
  `${BASE}/handbell_a.m4a`,
] as const;

export const XMAS_BELLS_FIRST_DELAY_S: readonly [number, number] = [3, 6];
export const XMAS_BELLS_INTERVAL_S: readonly [number, number] = [6, 15];
/** Pitch variation: playbackRate 1 +/- this. */
export const XMAS_BELLS_PITCH_RANGE = 0.03;
/** Volume variation: +/- this many dB. */
export const XMAS_BELLS_GAIN_RANGE_DB = 1.5;
export const XMAS_BELLS_MAX_VOICES = 2;
/** Output level into the cabin bus (set from the offline level check, see PR). */
export const XMAS_BELLS_LEVEL = 0.65;

export interface ChristmasBellEvent {
  t: number;
  sample: number;
  rate: number;
  gain: number;
}

export interface ChristmasBellsOverlay {
  update(state: DriveState, t: number): void;
  load(): Promise<void>;
  dispose(): void;
  diagnostics(): {
    connected: boolean;
    loaded: number;
    events: number;
    skipped: number;
    voices: number;
    nextAt: number;
    log: ChristmasBellEvent[];
  };
}

/** Pure scheduler: random gaps in [6, 15] s, random sample without immediate repeat. */
export class ChristmasBellScheduler {
  private nextAt = -1;
  private lastSample = -1;
  constructor(
    private readonly rnd: () => number,
    private readonly sampleCount: number,
  ) {}

  private gap(range: readonly [number, number]) {
    return range[0] + (range[1] - range[0]) * this.rnd();
  }

  /** Returns an event when one is due at time `t`, else null. */
  step(t: number): ChristmasBellEvent | null {
    if (this.nextAt < 0) {
      this.nextAt = t + this.gap(XMAS_BELLS_FIRST_DELAY_S);
      return null;
    }
    if (t < this.nextAt) return null;
    let sample = Math.floor(this.rnd() * this.sampleCount);
    if (sample >= this.sampleCount) sample = this.sampleCount - 1;
    if (sample === this.lastSample && this.sampleCount > 1) {
      sample = (sample + 1 + Math.floor(this.rnd() * (this.sampleCount - 1))) % this.sampleCount;
    }
    this.lastSample = sample;
    const rate = 1 + (this.rnd() * 2 - 1) * XMAS_BELLS_PITCH_RANGE;
    const db = (this.rnd() * 2 - 1) * XMAS_BELLS_GAIN_RANGE_DB;
    const ev = { t, sample, rate, gain: 10 ** (db / 20) };
    this.nextAt = t + this.gap(XMAS_BELLS_INTERVAL_S);
    return ev;
  }

  get upcoming() {
    return this.nextAt;
  }
}

const cache = new Map<string, Promise<ArrayBuffer>>();

export function createChristmasBellsOverlay(
  ctx: BaseAudioContext,
  destination: AudioNode,
  options: { level?: number; seed?: number } = {},
): ChristmasBellsOverlay {
  const rnd = bellRandom(options.seed ?? 0xc4a157e1);
  const scheduler = new ChristmasBellScheduler(rnd, XMAS_BELL_URLS.length);
  const buffers: Array<AudioBuffer | undefined> = XMAS_BELL_URLS.map(() => undefined);
  const out = ctx.createGain();
  out.gain.value = options.level ?? XMAS_BELLS_LEVEL;
  out.connect(destination);

  let disposed = false;
  let connected = true;
  let events = 0;
  let skipped = 0;
  const log: ChristmasBellEvent[] = [];
  const live = new Set<AudioBufferSourceNode>();

  const play = (ev: ChristmasBellEvent, t: number) => {
    const buf = buffers[ev.sample];
    if (!buf) return;
    if (live.size >= XMAS_BELLS_MAX_VOICES) {
      skipped += 1;
      return;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = ev.rate;
    const g = ctx.createGain();
    g.gain.value = ev.gain;
    src.connect(g);
    g.connect(out);
    src.onended = () => {
      live.delete(src);
      try {
        src.disconnect();
        g.disconnect();
      } catch {
        /* */
      }
    };
    live.add(src);
    src.start(t);
    events += 1;
    if (log.length < 128) log.push({ ...ev, t });
  };

  return {
    async load() {
      await Promise.all(
        XMAS_BELL_URLS.map(async (url, i) => {
          let p = cache.get(url);
          if (!p) {
            p = fetchBytesWithRetry(url, "christmas-bell");
            p.catch(() => cache.delete(url));
            cache.set(url, p);
          }
          const bytes = await p;
          if (disposed) return;
          buffers[i] = await ctx.decodeAudioData(bytes.slice(0));
        }),
      );
    },
    update(_state, t) {
      if (disposed) return;
      const ev = scheduler.step(t);
      if (ev) play(ev, Math.max(t, ctx.currentTime));
    },
    diagnostics: () => ({
      connected: connected && !disposed,
      loaded: buffers.filter(Boolean).length,
      events,
      skipped,
      voices: live.size,
      nextAt: scheduler.upcoming,
      log: [...log],
    }),
    dispose() {
      if (disposed) return;
      disposed = true;
      try {
        const t = ctx.currentTime;
        out.gain.setTargetAtTime(0, t, 0.05);
        for (const s of live) s.stop(t + 0.3);
      } catch {
        /* closed context */
      }
      setTimeout(() => {
        out.disconnect();
        connected = false;
      }, 400);
    },
  };
}

export const CHRISTMAS_BELL_CREDITS: RecordedCredit[] = [
  {
    title: "clock-chime-tubebells-handbells-vibes (gsb1039)",
    author: "gsb1039",
    licence: "CC0 1.0",
    licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:415061_gsb1039_clock-chime-tubebells-handbells-vibes.wav",
    usedIn: "Santa V8 Sleigh (random Christmas bells: chime_a-d)",
    attribution:
      "clock-chime-tubebells-handbells-vibes by gsb1039 (Wikimedia Commons), CC0 1.0, edited (trimmed, faded).",
  },
  {
    title: "Zaječí zvony kostel 2025",
    author: "Nostrifikator",
    licence: "CC0 1.0",
    licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Zajeci_zvony_kostel_2025.ogg",
    usedIn: "Santa V8 Sleigh (random Christmas bells: church_a-b)",
    attribution:
      "Zaječí zvony kostel 2025 by Nostrifikator (Wikimedia Commons), CC0 1.0, edited (trimmed, faded).",
  },
  {
    title: "Striking a bell 15cm large (PDSounds #517)",
    author: "stephan",
    licence: "Public domain",
    licenceUrl: "https://commons.wikimedia.org/wiki/File:Striking_a_bell_15cm_large.ogg",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Striking_a_bell_15cm_large.ogg",
    usedIn: "Santa V8 Sleigh (random Christmas bells: handbell_a)",
    attribution:
      "Striking a bell 15cm large by stephan (PDSounds via Wikimedia Commons), public domain, edited (trimmed, faded).",
  },
];
