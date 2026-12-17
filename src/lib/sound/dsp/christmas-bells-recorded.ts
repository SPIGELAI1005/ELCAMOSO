/**
 * Santa V8's recorded sleigh bells: a quiet rolling rhythm that follows speed.
 * Recognizable jingles fall in loose clusters, over a soft bed above 5 km/h.
 * Rare fuller shakes answer movement or suggest wind at idle and near-idle.
 * Samples and credits are shared assets; this scheduler belongs only to Santa V8.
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

export const CHRISTMAS_BELLS_FIRST_DELAY_S = 1.35;
export const CHRISTMAS_BELLS_PITCH_RANGE = 0.018;
export const CHRISTMAS_BELLS_GAIN_RANGE_DB = 0.65;
export const CHRISTMAS_BELLS_MAX_VOICES = 3; // Strikes only; one separate movement loop.
/** Keep the repeated bells well below the old accent level (0.75). */
export const CHRISTMAS_BELLS_LEVEL = 0.3;

// The second bell in the original Santa V8 comparison render (at 9.65 s).
const MAIN_CLIP = CHRISTMAS_BELL_CLIPS.findIndex(([name]) => name === "sparkle_d");
const MAIN_RATE = 0.9845;
const OFFBEAT_CLIPS = CHRISTMAS_BELL_CLIPS.flatMap(([name], i) =>
  name.startsWith("sparkle_") && i !== MAIN_CLIP ? [i] : [],
);
const MOVEMENT_CLIP = CHRISTMAS_BELL_CLIPS.findIndex(([name]) => name === "shake_long_a");
const ACCENT_CLIPS = CHRISTMAS_BELL_CLIPS.flatMap(([name], i) =>
  name.startsWith("shake_mid_") ? [i] : [],
);
export const CHRISTMAS_BELL_ROLLING_SAMPLES = [
  MAIN_CLIP,
  ...OFFBEAT_CLIPS,
  MOVEMENT_CLIP,
  ...ACCENT_CLIPS,
];
const BPM_STEPS = [
  [0, 40],
  [20, 60],
  [30, 70],
  [40, 80],
  [50, 90],
  [75, 96],
] as const;
const MAX_TICK_GAP_S = 0.35;
const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const smoothstep = (x: number) => {
  const u = clamp(x);
  return u * u * (3 - 2 * u);
};

export function christmasBellTempo(kmh: number): number {
  const speed = Number.isFinite(kmh) ? Math.max(0, kmh) : 0;
  for (let i = 1; i < BPM_STEPS.length; i++) {
    const [v1, b1] = BPM_STEPS[i]!;
    if (speed <= v1) {
      const [v0, b0] = BPM_STEPS[i - 1]!;
      return b0 + ((b1 - b0) * (speed - v0)) / (v1 - v0);
    }
  }
  return BPM_STEPS[BPM_STEPS.length - 1]![1];
}

export interface ChristmasBellEvent {
  t: number;
  sample: number;
  kind: "beat" | "offbeat" | "gust" | "motion";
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
    movement: boolean;
    nextAt: number;
    log: ChristmasBellEvent[];
  };
}

/** A small repertoire of natural-sounding clusters, with space to hear the V8. */
const PHRASES = [
  [1, 0, 0.63, 0, 0.4, 0, 0, 0],
  [1, 0.36, 0, 0, 0.69, 0, 0, 0],
  [0.65, 0, 0, 1, 0, 0.43, 0, 0],
  [1, 0, 0, 0.47, 0, 0.62, 0, 0.36],
  [0.68, 0, 1, 0.36, 0, 0, 0.5, 0],
  [1, 0, 0.46, 0, 0, 0, 0.62, 0],
] as const;

type BellControls = Partial<
  Pick<DriveState, "acceleration" | "accelerationEstimated" | "throttle" | "rpm" | "isShifting">
>;

export class ChristmasBellScheduler {
  private startAt = -1;
  private lastT = -1;
  private nextAt = -1;
  private speedKmh = 0;
  private phase = 0;
  private phrase = 0;
  private slot = 0;
  private phrasesUntilRest = 4;
  private restSlots = 0;
  private moving = false;
  private sway = 1;
  private lastSmall = -1;
  private lastAccent = -1;
  private gustAt = Infinity;
  private accentReady = 0;
  private duckUntil = 0;
  private impulseAge = 0;
  private impulseWasOn = false;
  private lastDemand = 0;
  private rpmBase = 0;

  constructor(private readonly rnd: () => number) {
    this.phrase = Math.floor(rnd() * PHRASES.length);
  }

  private pick(pool: readonly number[], previous: number) {
    const choices = pool.filter((i) => i !== previous);
    return choices[Math.floor(this.rnd() * choices.length)]!;
  }

  private event(t: number, kind: ChristmasBellEvent["kind"], level: number): ChristmasBellEvent {
    let sample = MAIN_CLIP;
    if (kind === "offbeat") {
      sample = this.pick(OFFBEAT_CLIPS, this.lastSmall);
      this.lastSmall = sample;
    } else if (kind === "gust" || kind === "motion") {
      sample = this.pick(ACCENT_CLIPS, this.lastAccent);
      this.lastAccent = sample;
    }
    const rate =
      (kind === "beat" ? MAIN_RATE : 1) + (2 * this.rnd() - 1) * CHRISTMAS_BELLS_PITCH_RANGE;
    const db = (2 * this.rnd() - 1) * CHRISTMAS_BELLS_GAIN_RANGE_DB;
    return { t, sample, kind, rate, gain: level * 10 ** (db / 20) };
  }

  step(t: number, kmh: number, controls: BellControls = {}): ChristmasBellEvent | null {
    if (!Number.isFinite(t)) return null;
    const speed = Number.isFinite(kmh) ? clamp(kmh, 0, 160) : 0;
    const throttle = controls.throttle ?? 0;
    const rpm = controls.rpm ?? 0;
    if (this.startAt < 0) {
      this.startAt = this.lastT = t;
      this.speedKmh = speed;
      this.gustAt = t + 15 + 10 * this.rnd();
      this.rpmBase = rpm;
      this.lastDemand = throttle;
      return null;
    }
    const dt = t - this.lastT;
    if (dt <= 0) return null;
    this.lastT = t;
    this.speedKmh += (speed - this.speedKmh) * (1 - Math.exp(-dt / 0.38));
    const demandRise = throttle - this.lastDemand;
    const rpmRise = rpm - this.rpmBase;
    this.lastDemand += demandRise * (1 - Math.exp(-dt / 0.45));
    this.rpmBase += rpmRise * (1 - Math.exp(-dt / 0.55));
    if (dt > MAX_TICK_GAP_S) {
      this.impulseAge = 0;
      if (t >= this.gustAt) this.gustAt = t + 15 + 10 * this.rnd();
      return null; // No makeup hits after a suspended audio timeline.
    }

    // A real pull-away, a weight shift under braking, or a rev while parked.
    // Require a sustained onset and rearm only once the input has settled.
    const accel = controls.accelerationEstimated ?? controls.acceleration ?? 0;
    const low = speed < 14;
    const impulse =
      !controls.isShifting &&
      ((low &&
        ((accel > 1.15 && throttle > 0.17) ||
          accel < -1.65 ||
          (speed < 5 && throttle > 0.32 && (demandRise > 0.19 || rpmRise > 350)))) ||
        (!low && ((accel > 1.9 && demandRise > 0.12) || accel < -2.35)));
    this.impulseAge = impulse ? this.impulseAge + dt : 0;
    if (!impulse) this.impulseWasOn = false;
    const onset = this.impulseAge >= 0.15 && !this.impulseWasOn;
    if (onset) this.impulseWasOn = true;

    if (t - this.startAt < CHRISTMAS_BELLS_FIRST_DELAY_S) return null;
    if (t >= this.accentReady && (onset || (speed < 12 && t >= this.gustAt))) {
      this.accentReady = t + 9 + 6 * this.rnd();
      this.gustAt = t + 19 + 15 * this.rnd();
      this.duckUntil = t + 1.75;
      return this.event(t, onset ? "motion" : "gust", onset ? 1.18 : 0.99);
    }
    // Never queue a "missed" gust for the first frame after stopping.
    if (t >= this.gustAt) this.gustAt = t + 15 + 11 * this.rnd();

    if (speed < 5 || this.speedKmh < 5) {
      this.phase = 0;
      this.moving = false;
      this.restSlots = 0;
      this.nextAt = -1;
      return null;
    }
    if (!this.moving) {
      this.moving = true;
      this.phase = 0.62;
      this.slot = 0;
    }
    const slotRate = (2 * christmasBellTempo(this.speedKmh) * this.sway) / 60;
    this.phase += dt * slotRate;
    this.nextAt = t + Math.max(0, 1 - this.phase) / slotRate;
    if (this.phase < 1) return null;
    this.phase -= 1;
    if (this.restSlots > 0) {
      this.restSlots -= 1;
      return null;
    }
    const pattern = PHRASES[this.phrase]!;
    const weight = pattern[this.slot++]!;
    if (this.slot >= pattern.length) {
      const leap = 1 + Math.floor(this.rnd() * (PHRASES.length - 1));
      this.phrase = (this.phrase + leap) % PHRASES.length;
      this.slot = 0;
      if (--this.phrasesUntilRest === 0) {
        this.restSlots = 4 + Math.floor(this.rnd() * 3);
        this.phrasesUntilRest = 3 + Math.floor(this.rnd() * 4);
      }
    }
    this.sway = 0.91 + 0.18 * this.rnd();
    if (t < this.duckUntil || weight === 0 || (weight < 0.48 && this.speedKmh < 18)) return null;

    const motionLevel = 0.12 + 0.41 * smoothstep((this.speedKmh - 5) / 39);
    const kind = weight >= 0.95 ? "beat" : "offbeat";
    return this.event(t, kind, motionLevel * weight);
  }

  get breathing() {
    return this.restSlots > 0;
  }

  get upcoming() {
    return this.nextAt;
  }
}

const cache = new Map<string, Promise<ArrayBuffer>>();

/** Crossfade the end of the recording into its start, without silent padding at the seam. */
function makeMovementLoop(ctx: BaseAudioContext, recording: AudioBuffer): AudioBuffer {
  const hz = recording.sampleRate;
  const start = Math.round(0.04 * hz);
  const end = Math.min(recording.length, Math.round(2.84 * hz));
  const fade = Math.round(0.35 * hz);
  if (end - start <= 2 * fade) return recording;
  const length = end - start - fade;
  const loop = ctx.createBuffer(1, length, hz);
  const input = recording.getChannelData(0);
  const output = loop.getChannelData(0);
  output.set(input.subarray(start + fade, end));
  for (let i = 0; i < fade; i++) {
    const j = length - fade + i;
    const mix = smoothstep(i / (fade - 1));
    output[j] = output[j]! * (1 - mix) + input[start + i]! * mix;
  }
  return loop;
}

export function createChristmasBellsOverlay(
  ctx: BaseAudioContext,
  destination: AudioNode,
  options: { level?: number; seed?: number } = {},
): ChristmasBellsOverlay {
  const rnd = bellRandom(options.seed ?? 0xc4a157e1);
  const scheduler = new ChristmasBellScheduler(rnd);
  const buffers = new Map<number, { buffer: AudioBuffer; trim: number; level: number }>();
  const out = ctx.createGain();
  out.gain.value = options.level ?? CHRISTMAS_BELLS_LEVEL;
  const soften = ctx.createBiquadFilter();
  soften.type = "lowpass";
  soften.frequency.value = 8_500;
  soften.Q.value = 0.6;
  out.connect(soften);
  soften.connect(destination);

  let disposed = false;
  let connected = true;
  let events = 0;
  let skipped = 0;
  let movement: AudioBufferSourceNode | undefined;
  let movementBuffer: AudioBuffer | undefined;
  let movementTarget = 0;
  const movementGain = ctx.createGain();
  movementGain.gain.value = 0;
  movementGain.connect(out);

  const updateMovement = (kmh: number, t: number) => {
    if (!movementBuffer || (!movement && kmh < 5)) return;
    if (!movement) {
      movement = ctx.createBufferSource();
      movement.buffer = movementBuffer;
      movement.loop = true;
      movement.connect(movementGain);
      movement.start(t);
    }
    const roll = smoothstep((kmh - 5) / 35);
    const target = kmh < 5 ? 0 : (0.024 + 0.23 * roll) * (scheduler.breathing ? 0.45 : 1);
    if (Math.abs(target - movementTarget) >= 0.003 || (target === 0 && movementTarget !== 0)) {
      movementTarget = target;
      movementGain.gain.setTargetAtTime(target, t, target === 0 ? 0.16 : 0.38);
      movement.playbackRate.setTargetAtTime(0.77 + 0.33 * roll, t, 0.45);
    }
  };
  const log: ChristmasBellEvent[] = [];
  const live = new Set<AudioBufferSourceNode>();
  // End times follow the audio timeline, including pre-scheduled offline rendering.
  let voiceEnds: number[] = [];

  const play = (ev: ChristmasBellEvent, t: number) => {
    const sample = buffers.get(ev.sample);
    if (!sample) return;
    voiceEnds = voiceEnds.filter((end) => end > t);
    if (voiceEnds.length >= CHRISTMAS_BELLS_MAX_VOICES) {
      skipped += 1;
      return;
    }
    const src = ctx.createBufferSource();
    src.buffer = sample.buffer;
    src.playbackRate.value = ev.rate;
    const end = t + sample.trim / ev.rate;
    const g = ctx.createGain();
    const level = ev.gain * sample.level;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + 0.007);
    g.gain.setValueAtTime(level, end - Math.min(0.055, (end - t) / 2));
    g.gain.linearRampToValueAtTime(0, end);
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
    voiceEnds.push(end);
    src.start(t, 0, sample.trim);
    events += 1;
    if (log.length < 128) log.push({ ...ev, t });
  };

  return {
    async load() {
      await Promise.all(
        CHRISTMAS_BELL_ROLLING_SAMPLES.map(async (i) => {
          const url = CHRISTMAS_BELL_URLS[i]!;
          let p = cache.get(url);
          if (!p) {
            p = fetchBytesWithRetry(url, "christmas-bell");
            p.catch(() => cache.delete(url));
            cache.set(url, p);
          }
          const bytes = await p;
          if (disposed) return;
          const buffer = await ctx.decodeAudioData(bytes.slice(0));
          if (disposed) return;
          if (i === MOVEMENT_CLIP) {
            movementBuffer = makeMovementLoop(ctx, buffer);
            return;
          }
          const trim = buffer.duration;
          const data = buffer.getChannelData(0);
          let peak = 0;
          for (let f = 0; f < Math.round(trim * buffer.sampleRate); f++) {
            peak = Math.max(peak, Math.abs(data[f] ?? 0));
          }
          buffers.set(i, { buffer, trim, level: Math.min(1.45, 0.54 / Math.max(peak, 0.1)) });
        }),
      );
    },
    update(state, t) {
      if (disposed) return;
      const kmh = Number.isFinite(state.speed) ? state.speed * 3.6 : 0;
      const ev = scheduler.step(t, kmh, state);
      const at = Math.max(t, ctx.currentTime);
      if (ev) play(ev, at);
      if (movement || kmh >= 5) updateMovement(kmh, at);
    },
    diagnostics: () => ({
      connected: connected && !disposed,
      loaded: buffers.size + Number(!!movementBuffer),
      events,
      skipped,
      voices: voiceEnds.filter((end) => end > ctx.currentTime).length,
      movement: !!movement && !disposed,
      nextAt: scheduler.upcoming,
      log: [...log],
    }),
    dispose() {
      if (disposed) return;
      disposed = true;
      try {
        const t = ctx.currentTime;
        out.gain.setTargetAtTime(0, t, 0.05);
        movement?.stop(t + 0.3);
        for (const s of live) s.stop(t + 0.3);
      } catch {
        /* closed context */
      }
      setTimeout(() => {
        movement?.disconnect();
        movementGain.disconnect();
        out.disconnect();
        soften.disconnect();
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
    usedIn: "Santa V8 Sleigh (movement layer and full shakes; shake_long_a and shake_mid_a-c)",
    attribution:
      "Soothing jingling little bells ambience by stephan (PDSounds via Wikimedia Commons), public domain, edited (shakes cut out, filtered, faded).",
  },
  {
    title: "Windglockenspiel Koshi (wind chime with bell rods)",
    author: "Membeth",
    licence: "CC0 1.0",
    licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Windglockenspiel.Koshi.ogg",
    usedIn: "Christmas bell sample pack (glock_a-b; not used in the rolling layer)",
    attribution:
      "Windglockenspiel Koshi by Membeth (Wikimedia Commons), CC0 1.0, edited (two notes cut out, pitched up an octave, faded).",
  },
];
