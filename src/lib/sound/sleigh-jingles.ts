/**
 * Santa Christmas Sleigh: real, high-pitched Christmas sleigh-bell jingles at random.
 *
 * Replaces the old synthesized bells/chimes on this profile. Six short pre-decoded mono
 * one-shots (sleigh-v2/bells.m4a, ~130 KB) of real sleigh bells (all CC0, see
 * SLEIGH_JINGLE_CREDITS). Light by design: one BufferSource + one GainNode per jingle into one
 * shared output gain; no filters, no effects, at most SLEIGH_JINGLE_MAX_VOICES at once.
 * Random, never a loop: first jingle 3-6 s after start, then a random 6-15 s gap; each one picks a
 * random clip (never the same twice in a row), +/-3 % pitch and +/-1.5 dB volume.
 */
import type { DriveState } from "@/lib/drive/model";
import { fetchPackBytes, type PackClip, SLEIGH_LEVELS, sliceClips } from "@/lib/sound/sleigh-pack";
import type { RecordedCredit } from "@/lib/sound/realism/v2/recorded-loops";

export const SLEIGH_JINGLES_URL = "/sample-packs/recorded/sleigh-v2/bells.m4a";
export const SLEIGH_JINGLES_SOURCE_SAMPLES = 550081;
export interface JingleClip extends PackClip {
  name: string;
}
export const SLEIGH_JINGLE_CLIPS: readonly JingleClip[] = [
  { name: "selector_hit", start: 0.25, end: 1.13 },
  { name: "beerbelly_a", start: 1.43, end: 3.14 },
  { name: "beerbelly_b", start: 3.44, end: 5.16 },
  { name: "beerbelly_c", start: 5.46, end: 7.19 },
  { name: "stagno_a", start: 7.49, end: 9.19 },
  { name: "stagno_b", start: 9.49, end: 11.16 },
];
export const SLEIGH_JINGLE_FIRST_DELAY_S: readonly [number, number] = [3, 6];
export const SLEIGH_JINGLE_INTERVAL_S: readonly [number, number] = [6, 15];
export const SLEIGH_JINGLE_PITCH_RANGE = 0.03;
export const SLEIGH_JINGLE_GAIN_RANGE_DB = 1.5;
export const SLEIGH_JINGLE_MAX_VOICES = 2;

export interface JingleEvent {
  clip: number;
  rate: number;
  gain: number;
}

/** Pure trigger logic (unit-tested). `t` is seconds. */
export class JingleScheduler {
  private nextAt: number | null = null;
  private last = -1;

  constructor(
    private readonly rand: () => number = Math.random,
    private readonly count: number = SLEIGH_JINGLE_CLIPS.length,
  ) {}

  private between(lo: number, hi: number) {
    return lo + this.rand() * (hi - lo);
  }

  step(t: number): JingleEvent | null {
    if (this.nextAt === null) {
      this.nextAt = t + this.between(...SLEIGH_JINGLE_FIRST_DELAY_S);
      return null;
    }
    if (t < this.nextAt) return null;
    let clip = Math.min(this.count - 1, Math.floor(this.rand() * this.count));
    if (clip === this.last)
      clip = (clip + 1 + Math.floor(this.rand() * (this.count - 1))) % this.count;
    this.last = clip;
    this.nextAt = t + this.between(...SLEIGH_JINGLE_INTERVAL_S);
    const db = (this.rand() * 2 - 1) * SLEIGH_JINGLE_GAIN_RANGE_DB;
    return {
      clip,
      rate: 1 + (this.rand() * 2 - 1) * SLEIGH_JINGLE_PITCH_RANGE,
      gain: 10 ** (db / 20),
    };
  }
}

export class SleighJingles {
  private buffers: AudioBuffer[] = [];
  private out: GainNode;
  private disposed = false;
  /** Scheduled end times (s) of the voices still sounding; time-based so it also holds in offline renders. */
  private endTimes: number[] = [];
  private skipped = 0;
  readonly scheduler: JingleScheduler;
  private readonly log: string[] = [];
  played = 0;

  constructor(
    private readonly ctx: BaseAudioContext,
    destination: AudioNode,
    rand: () => number = Math.random,
  ) {
    this.scheduler = new JingleScheduler(rand);
    this.out = ctx.createGain();
    this.out.gain.value = SLEIGH_LEVELS.jingles;
    this.out.connect(destination);
  }

  get ready(): boolean {
    return this.buffers.length === SLEIGH_JINGLE_CLIPS.length;
  }

  async load(): Promise<void> {
    const bytes = await fetchPackBytes(SLEIGH_JINGLES_URL, "sleigh-jingles");
    if (this.disposed) return;
    const pack = await this.ctx.decodeAudioData(bytes.slice(0));
    if (this.disposed) return;
    this.buffers = sliceClips(this.ctx, pack, SLEIGH_JINGLE_CLIPS, SLEIGH_JINGLES_SOURCE_SAMPLES);
  }

  update(_state: DriveState, t: number) {
    if (this.disposed || !this.ready) return;
    const ev = this.scheduler.step(t);
    if (!ev) return;
    this.endTimes = this.endTimes.filter((e) => e > t);
    if (this.endTimes.length >= SLEIGH_JINGLE_MAX_VOICES) {
      this.skipped += 1;
      return;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers[ev.clip]!;
    src.playbackRate.value = ev.rate;
    const g = this.ctx.createGain();
    g.gain.value = ev.gain;
    src.connect(g);
    g.connect(this.out);
    src.start(t + 0.02);
    const clipDef = SLEIGH_JINGLE_CLIPS[ev.clip]!;
    this.endTimes.push(t + 0.02 + (clipDef.end - clipDef.start) / ev.rate);
    this.played += 1;
    if (this.log.length < 64)
      this.log.push(`${SLEIGH_JINGLE_CLIPS[ev.clip]!.name}@${t.toFixed(2)}`);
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
      skipped: this.skipped,
      log: [...this.log],
    };
  }

  dispose() {
    this.disposed = true;
    this.out.disconnect();
  }
}

const CC0 = "https://creativecommons.org/publicdomain/zero/1.0/";
const FS_NOTE =
  "Freesound CC0 (the public preview file was used; cut, high-passed and level-matched)";
export const SLEIGH_JINGLE_CREDITS: RecordedCredit[] = [
  ["Sleigh bells hit (Freesound #369506)", "Selector", 369506, "Selector"],
  ["sleigh bells8_DPA_omni.wav (Freesound #550320)", "beerbelly38", 550320, "beerbelly38"],
  ["sleigh bells_.wav (Freesound #705771)", "Stagno", 705771, "Stagno"],
].map(([title, author, id, user]) => ({
  title: String(title),
  author: String(author),
  licence: "CC0 1.0",
  licenceUrl: CC0,
  sourceUrl: `https://freesound.org/people/${user}/sounds/${id}/`,
  usedIn: "Santa Christmas Sleigh (random Christmas sleigh-bell jingles)",
  attribution: `${title} by ${author}, CC0 1.0. ${FS_NOTE}.`,
}));
