/**
 * Santa Christmas Sleigh: now-and-then deer calls (grunts, groans, barks, one rare bugle).
 *
 * Light by design: ONE small mono m4a (sleigh-v1/calls.m4a, ~110 KB) is decoded once, cut into
 * short AudioBuffers, and each call is a single buffer source through a gain node into the
 * cabin bus. No filters, no synth, no per-frame work (the scheduler only compares a clock), and
 * at most one call plays at a time. Calls are random in kind, length of gap and rate (never on a
 * fixed loop), sparse (about one every 30-75 s), and wait for the carriage "brrr" snorts.
 *
 * Source: the elk / deer calls come from George's "Weird Deer Sounds" video (elk, fallow, red, roe,
 * sambar, moose and water deer; no reindeer is in it). They were cut, gently denoised and
 * level-matched offline. PROVENANCE: the video is a social-media compilation of third-party
 * wildlife recordings; its licence is not known, so the clips must be cleared (or replaced by CC0
 * recordings) before this ships. The clips have not been checked by ear.
 */
import { fetchBytesWithRetry } from "@/lib/sound/fetch-bytes";
import type { DriveState } from "@/lib/drive/model";

export const REINDEER_CALL_PROFILE_ID = "santa-christmas-sleigh";

export function isReindeerCallProfile(id: string | null | undefined): boolean {
  return id === REINDEER_CALL_PROFILE_ID;
}

export const REINDEER_CALLS_URL = "/sample-packs/recorded/sleigh-v1/calls.m4a";
/** Decoded length of the file without AAC priming (to detect decoders that keep it). */
export const REINDEER_CALLS_SOURCE_SAMPLES = 815034;
const AAC_DELAY = 1024;
const PACK_SAMPLE_RATE = 48000;

export type ReindeerCallKind = "grunt" | "groan" | "bark" | "bugle";

export interface ReindeerCallClip {
  kind: ReindeerCallKind;
  /** Which animal in the source video. */
  name: string;
  /** Seconds inside calls.m4a (each clip has >= 0.25 s of silence around it). */
  start: number;
  end: number;
}

export const REINDEER_CALL_CLIPS: readonly ReindeerCallClip[] = [
  { kind: "grunt", name: "fallow_a", start: 0.25, end: 0.75 },
  { kind: "grunt", name: "fallow_b", start: 1.05, end: 1.6 },
  { kind: "grunt", name: "fallow_c", start: 1.9, end: 2.4 },
  { kind: "grunt", name: "sambar_a", start: 2.7, end: 3.0999 },
  { kind: "grunt", name: "sambar_b", start: 3.3999, end: 3.7999 },
  { kind: "groan", name: "red_a", start: 4.0999, end: 5.2499 },
  { kind: "groan", name: "red_b", start: 5.5499, end: 7.1999 },
  { kind: "groan", name: "moose", start: 7.4999, end: 9.4999 },
  { kind: "bark", name: "roe_a", start: 9.7999, end: 10.4599 },
  { kind: "bark", name: "roe_b", start: 10.7599, end: 11.5099 },
  { kind: "bark", name: "waterdeer_a", start: 11.8099, end: 12.9099 },
  { kind: "bark", name: "waterdeer_b", start: 13.2099, end: 14.1799 },
  { kind: "bugle", name: "elk", start: 14.4799, end: 16.6799 },
];

/** Odds per kind: mostly short grunts, the bugle is rare. Sums to 1. */
export const REINDEER_KIND_ODDS: Readonly<Record<ReindeerCallKind, number>> = {
  grunt: 0.5,
  groan: 0.3,
  bark: 0.15,
  bugle: 0.05,
};

export const REINDEER_TIMING = {
  /** First call this long after the sleigh starts (s). */
  firstMin: 14,
  firstMax: 30,
  /** Gap between calls, start to start (s), random each time. */
  gapMin: 30,
  gapMax: 75,
  /** Hard floor between the end of a call and the next start (s). */
  afterClipGap: 6,
  /** Stay clear of the carriage snorts by this much (s). */
  snortClear: 3,
} as const;

/** Calls sit under the hooves / bells (same bus as the snorts, which use 0.32). */
export const REINDEER_LEVEL = 0.3;

export interface ReindeerCallEvent {
  /** Index into REINDEER_CALL_CLIPS. */
  clip: number;
  rate: number;
  gain: number;
}

/** Pure trigger logic (unit-tested). `t` is seconds. At most one call at a time. */
export class ReindeerCallScheduler {
  private nextAt: number | null = null;
  private playingUntil = Number.NEGATIVE_INFINITY;
  private lastClip = -1;

  constructor(
    private readonly rand: () => number = Math.random,
    private readonly clips: readonly ReindeerCallClip[] = REINDEER_CALL_CLIPS,
  ) {}

  private between(min: number, max: number) {
    return min + this.rand() * (max - min);
  }

  private pick(): number {
    let u = this.rand();
    let kind: ReindeerCallKind = "grunt";
    for (const k of Object.keys(REINDEER_KIND_ODDS) as ReindeerCallKind[]) {
      kind = k;
      u -= REINDEER_KIND_ODDS[k];
      if (u < 0) break;
    }
    const pool = this.clips
      .map((c, i) => ({ c, i }))
      .filter((x) => x.c.kind === kind && x.i !== this.lastClip);
    if (!pool.length) return 0;
    return pool[Math.min(pool.length - 1, Math.floor(this.rand() * pool.length))]!.i;
  }

  /** `lastSnortAt` is the clock time of the latest snort (or a huge negative number). */
  step(t: number, lastSnortAt = Number.NEGATIVE_INFINITY): ReindeerCallEvent | null {
    if (this.nextAt === null) {
      this.nextAt = t + this.between(REINDEER_TIMING.firstMin, REINDEER_TIMING.firstMax);
      return null;
    }
    if (t < this.nextAt) return null;
    if (t < this.playingUntil + REINDEER_TIMING.afterClipGap) return null;
    if (Math.abs(t - lastSnortAt) < REINDEER_TIMING.snortClear) return null;
    const clip = this.pick();
    this.lastClip = clip;
    const c = this.clips[clip]!;
    const rate = 0.96 + this.rand() * 0.08;
    this.playingUntil = t + (c.end - c.start) / rate;
    this.nextAt = t + this.between(REINDEER_TIMING.gapMin, REINDEER_TIMING.gapMax);
    return { clip, rate, gain: 0.7 + this.rand() * 0.3 };
  }
}

const cache = new Map<string, Promise<ArrayBuffer>>();

export class ReindeerCalls {
  private buffers: AudioBuffer[] = [];
  private out: GainNode;
  private disposed = false;
  readonly scheduler: ReindeerCallScheduler;
  /** Number of calls started (diagnostics / tests). */
  played = 0;
  private readonly log: string[] = [];

  constructor(
    private readonly ctx: BaseAudioContext,
    destination: AudioNode,
    private readonly lastSnortAt: () => number = () => Number.NEGATIVE_INFINITY,
    rand: () => number = Math.random,
  ) {
    this.scheduler = new ReindeerCallScheduler(rand);
    this.out = ctx.createGain();
    this.out.gain.value = REINDEER_LEVEL;
    this.out.connect(destination);
  }

  get ready(): boolean {
    return this.buffers.length === REINDEER_CALL_CLIPS.length;
  }

  async load(): Promise<void> {
    let p = cache.get(REINDEER_CALLS_URL);
    if (!p) {
      p = fetchBytesWithRetry(REINDEER_CALLS_URL, "reindeer-calls");
      p.catch(() => cache.delete(REINDEER_CALLS_URL));
      cache.set(REINDEER_CALLS_URL, p);
    }
    const bytes = await p;
    if (this.disposed) return;
    const pack = await this.ctx.decodeAudioData(bytes.slice(0));
    if (this.disposed) return;
    const sr = pack.sampleRate;
    const offset = pack.length >= REINDEER_CALLS_SOURCE_SAMPLES + AAC_DELAY ? AAC_DELAY : 0;
    const src = pack.getChannelData(0);
    const scale = sr / PACK_SAMPLE_RATE;
    const out: AudioBuffer[] = [];
    for (const c of REINDEER_CALL_CLIPS) {
      const a = Math.max(0, Math.round(c.start * PACK_SAMPLE_RATE * scale) + offset);
      const b = Math.min(src.length, Math.round(c.end * PACK_SAMPLE_RATE * scale) + offset);
      const buf = this.ctx.createBuffer(1, Math.max(1, b - a), sr);
      buf.copyToChannel(src.slice(a, b), 0);
      out.push(buf);
    }
    this.buffers = out;
  }

  update(_state: DriveState, t: number) {
    if (this.disposed || !this.ready) return;
    const ev = this.scheduler.step(t, this.lastSnortAt());
    if (!ev) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers[ev.clip]!;
    src.playbackRate.value = ev.rate;
    const g = this.ctx.createGain();
    g.gain.value = ev.gain;
    src.connect(g);
    g.connect(this.out);
    src.start(t + 0.02);
    this.played += 1;
    if (this.log.length < 64) {
      this.log.push(`${REINDEER_CALL_CLIPS[ev.clip]!.name}@${t.toFixed(2)}`);
    }
    src.onended = () => {
      src.disconnect();
      g.disconnect();
    };
  }

  diagnostics() {
    return {
      connected: !this.disposed,
      ready: this.ready,
      played: this.played,
      log: [...this.log],
    };
  }

  dispose() {
    this.disposed = true;
    this.out.disconnect();
  }
}
