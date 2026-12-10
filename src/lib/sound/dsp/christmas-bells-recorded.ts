/**
 * Recorded Christmas jingle / sleigh bells: high, bright, occasional random accents.
 * Used by Santa V8 Sleigh (American Muscle V8 unchanged underneath). The samples live in the
 * shared folder /sample-packs/recorded/christmas-bells-v1/ so other Christmas profiles can reuse
 * them (CHRISTMAS_BELL_URLS / CHRISTMAS_BELL_CREDITS).
 *
 * - 16 short pre-decoded mono one-shots (CC0 / public-domain recordings, see CHRISTMAS_BELL_CREDITS):
 *   2 long rhythmic shakes, 3 medium shakes, 4 short jingles, 6 single sparkles, 2 glockenspiel
 *   notes (an octave up). No church, cow or low tube bells.
 * - Random gaps of 6-15 s (first bell after 3-6 s), never tied to speed or pull-away.
 * - Each bell: weighted random sample (no immediate repeat), playback rate 1 +/- 3 % and
 *   volume +/- 1.5 dB.
 * - Light by design: one BufferSource + one GainNode per bell, one shared output gain, no filters
 *   or effects, at most CHRISTMAS_BELLS_MAX_VOICES bells sounding at once.
 * - Own seeded random stream, so the engine's random draws are unchanged.
 */
import type { DriveState } from "@/lib/drive/model";
import { fetchBytesWithRetry } from "@/lib/sound/fetch-bytes";
import type { RecordedCredit } from "@/lib/sound/realism/v2/recorded-loops";
import { bellRandom } from "@/lib/sound/dsp/sleigh-bells-overlay";

export const CHRISTMAS_BELLS_BASE = "/sample-packs/recorded/christmas-bells-v1";

/** [file name, pick weight]. Shakes lead; single sparkles and glockenspiel notes are accents. */
export const CHRISTMAS_BELL_CLIPS: ReadonlyArray<readonly [string, number]> = [
  ["shake_long_a", 1],
  ["shake_long_b", 1],
  ["shake_mid_a", 1.5],
  ["shake_mid_b", 1.5],
  ["shake_mid_c", 1.5],
  ["shake_short_a", 1.5],
  ["shake_short_b", 1.5],
  ["shake_short_c", 1.5],
  ["shake_short_d", 1.5],
  ["sparkle_a", 1],
  ["sparkle_b", 1],
  ["sparkle_c", 1],
  ["sparkle_d", 1],
  ["sparkle_e", 1],
  ["sparkle_f", 1],
  ["glock_a", 0.6],
  ["glock_b", 0.6],
];

export const CHRISTMAS_BELL_URLS: readonly string[] = CHRISTMAS_BELL_CLIPS.map(
  ([name]) => `${CHRISTMAS_BELLS_BASE}/${name}.m4a`,
);

export const CHRISTMAS_BELLS_FIRST_DELAY_S: readonly [number, number] = [3, 6];
export const CHRISTMAS_BELLS_INTERVAL_S: readonly [number, number] = [6, 15];
/** Pitch variation: playbackRate 1 +/- this. */
export const CHRISTMAS_BELLS_PITCH_RANGE = 0.03;
/** Volume variation: +/- this many dB. */
export const CHRISTMAS_BELLS_GAIN_RANGE_DB = 1.5;
export const CHRISTMAS_BELLS_MAX_VOICES = 2;
/** Output level into the cabin bus (calibrated offline, see PR). */
export const CHRISTMAS_BELLS_LEVEL = 0.75; // calibrated on renders: bell A-weighted 250 ms peak sits about 3-7 dB above the V8 bed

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

/** Pure scheduler: random gaps in [6, 15] s, weighted random sample without immediate repeat. */
export class ChristmasBellScheduler {
  private nextAt = -1;
  private lastSample = -1;
  private readonly weights: number[];
  constructor(
    private readonly rnd: () => number,
    weights: readonly number[] = CHRISTMAS_BELL_CLIPS.map(([, w]) => w),
  ) {
    this.weights = [...weights];
  }

  private gap(range: readonly [number, number]) {
    return range[0] + (range[1] - range[0]) * this.rnd();
  }

  private pick(): number {
    const w = this.weights.map((v, i) => (i === this.lastSample ? 0 : v));
    const total = w.reduce((a, b) => a + b, 0);
    let u = this.rnd() * total;
    for (let i = 0; i < w.length; i++) {
      u -= w[i]!;
      if (u < 0) return i;
    }
    return w.length - 1;
  }

  /** Returns an event when one is due at time `t`, else null. */
  step(t: number): ChristmasBellEvent | null {
    if (this.nextAt < 0) {
      this.nextAt = t + this.gap(CHRISTMAS_BELLS_FIRST_DELAY_S);
      return null;
    }
    if (t < this.nextAt) return null;
    const sample = this.pick();
    this.lastSample = sample;
    const rate = 1 + (this.rnd() * 2 - 1) * CHRISTMAS_BELLS_PITCH_RANGE;
    const db = (this.rnd() * 2 - 1) * CHRISTMAS_BELLS_GAIN_RANGE_DB;
    const ev = { t, sample, rate, gain: 10 ** (db / 20) };
    this.nextAt = t + this.gap(CHRISTMAS_BELLS_INTERVAL_S);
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
  const scheduler = new ChristmasBellScheduler(rnd);
  const buffers: Array<AudioBuffer | undefined> = CHRISTMAS_BELL_URLS.map(() => undefined);
  const out = ctx.createGain();
  out.gain.value = options.level ?? CHRISTMAS_BELLS_LEVEL;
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
    if (live.size >= CHRISTMAS_BELLS_MAX_VOICES) {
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
        CHRISTMAS_BELL_URLS.map(async (url, i) => {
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
    title: "Sleigh bells (Wikimedia Commons)",
    author: "The Midnite Wolf",
    licence: "CC0 1.0",
    licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Sleigh_bells.wav",
    usedIn: "Santa V8 Sleigh (Christmas jingle bells: sparkle_a-f)",
    attribution:
      "Sleigh bells by The Midnite Wolf (Wikimedia Commons), CC0 1.0, edited (single jingles cut out, filtered, faded).",
  },
  {
    title: "Soothing jingling little bells ambience (PDSounds #423)",
    author: "stephan",
    licence: "Public domain",
    licenceUrl:
      "https://commons.wikimedia.org/wiki/File:Soothing_jingling_little_bells_ambience.ogg",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Soothing_jingling_little_bells_ambience.ogg",
    usedIn: "Santa V8 Sleigh (Christmas jingle bells: shake_long, shake_mid, shake_short)",
    attribution:
      "Soothing jingling little bells ambience by stephan (PDSounds via Wikimedia Commons), public domain, edited (shakes cut out, filtered, faded).",
  },
  {
    title: "Windglockenspiel Koshi (wind chime with bell rods)",
    author: "Membeth",
    licence: "CC0 1.0",
    licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Windglockenspiel.Koshi.ogg",
    usedIn: "Santa V8 Sleigh (Christmas bells: glock_a-b)",
    attribution:
      "Windglockenspiel Koshi by Membeth (Wikimedia Commons), CC0 1.0, edited (two notes cut out, pitched up an octave, faded).",
  },
];
