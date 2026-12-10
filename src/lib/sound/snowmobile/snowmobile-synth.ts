/**
 * Snowmobile loop-bank player (Dec 2026). Same idea as the Coyote V8 (PR #29): one decoded
 * bank of exactly periodic loops, crossfaded by rpm / load, replaces the live layered
 * synthesis. Per update only a handful of AudioParams move; no node is created while driving
 * except the occasional one-shot (clutch grab, overrun crackle).
 *
 *   engine loops : 8 rpm points x light / on / over, two neighbours + loads live at a time
 *   beds         : track lugs + slide rail + snow hiss + wind + sprocket whine, 3 speed loops
 *   one-shots    : CVT clutch engagement, overrun crackle
 *
 * The control model (CVT rpm hold, engagement, lift) is in ./model.ts.
 */
import type { DriveState } from "@/lib/drive/model";
import { CoyoteCrankClock } from "@/lib/sound/coyote-v8/coyote-synth";
import { fetchBytesWithRetry } from "@/lib/sound/fetch-bytes";
import { audioRandom } from "@/lib/sound/rng";
import type { StrategyBuses } from "@/lib/sound/realism/types";
import {
  SNOW_BANK_URL,
  SNOW_BEDS,
  SNOW_IDLE_RPM,
  SNOW_LOADS,
  SNOW_RPM_POINTS,
  blendSnowLoopSeams,
  createSnowCvt,
  snowAccelOf,
  snowAlignedOffset,
  snowBedLevel,
  snowBedWeights,
  snowLoopFor,
  snowLoopRate,
  snowOneShot,
  snowPointAligned,
  snowRpmWeights,
  stepSnowCvt,
  type SnowLoad,
  type SnowLoadWeights,
} from "./model";

export const SNOW_OUTPUT_GAIN = 0.63;
export const SNOW_BED_GAIN = 0.63;
export const SNOW_FALLBACK_DELAY_MS = 1500;
const RATE_TAU_S = 0.025;
const ENGAGE_COOLDOWN_S = 2.5;
const CRACKLE_COOLDOWN_S = 4;

const bankCache = new Map<string, Promise<ArrayBuffer>>();

function fetchBank(url: string): Promise<ArrayBuffer> {
  let p = bankCache.get(url);
  if (!p) {
    p = fetchBytesWithRetry(url, "Snowmobile bank", [300, 1200]);
    p.catch(() => bankCache.delete(url));
    bankCache.set(url, p);
  }
  return p;
}

/** Fetch + decode the bank (cached bytes, fresh decode per context). */
export async function loadSnowBank(ctx: BaseAudioContext): Promise<AudioBuffer> {
  const bytes = await fetchBank(SNOW_BANK_URL);
  const buffer = await ctx.decodeAudioData(bytes.slice(0));
  blendSnowLoopSeams(buffer.getChannelData(0), buffer.sampleRate);
  return buffer;
}

interface LoadVoice {
  src: AudioBufferSourceNode;
  gain: GainNode;
  lastGain: number;
  quietSince: number | null;
}

interface PointVoice {
  index: number;
  rpm: number;
  aligned: boolean;
  /** start phase (0..1 of the loop) shared by every load of an unaligned point */
  phase: number;
  out: GainNode;
  loads: Partial<Record<SnowLoad, LoadVoice>>;
  lastWeight: number;
  idleSince: number | null;
}

interface BedVoice {
  index: number;
  src: AudioBufferSourceNode;
  gain: GainNode;
  lastGain: number;
  lastRate: number;
  quietSince: number | null;
}

export interface SnowmobileDiagnostics {
  ready: boolean;
  fallback: boolean;
  rpm: number;
  demand: number;
  loads: SnowLoadWeights;
  activePoints: number[];
  liveSources: number;
  oneShotsFired: number;
  recentOneShots: string[];
}

function setParam(
  param: AudioParam,
  value: number,
  t: number,
  tau: number,
  last: number,
  eps: number,
) {
  if (Math.abs(value - last) <= eps) return last;
  param.setTargetAtTime(value, t, tau);
  return value;
}

export class SnowmobileLoopSynth {
  private ctx: BaseAudioContext | null = null;
  private loopBus: GainNode | null = null;
  private bedBus: GainNode | null = null;
  private shotBus: GainNode | null = null;
  private buffer: AudioBuffer | null = null;
  private points = new Map<number, PointVoice>();
  private beds = new Map<number, BedVoice>();
  private cvt = createSnowCvt();
  private loads: SnowLoadWeights = { light: 1, on: 0, over: 0 };
  private rpm = SNOW_IDLE_RPM;
  private demand = 0;
  private disposed = false;
  private clock = new CoyoteCrankClock(SNOW_IDLE_RPM);
  private clockReady = false;
  private lastT: number | null = null;
  private lastState: DriveState | null = null;
  private engageCooldownUntil = 0;
  private crackleCooldownUntil = 0;
  private popsEnabled = true;
  private live = new Set<AudioScheduledSourceNode>();
  private shotLog: string[] = [];
  private oneShotsFired = 0;
  private fallbackActive = false;
  private fallbackTimer: ReturnType<typeof setTimeout> | null = null;
  readonly ready: Promise<void>;
  private resolveReady: () => void = () => undefined;
  private readonly onFallback: (() => void) | null;

  constructor(options?: { onFallback?: () => void }) {
    this.onFallback = options?.onFallback ?? null;
    this.ready = new Promise((resolve) => {
      this.resolveReady = resolve;
    });
  }

  build(ctx: BaseAudioContext, buses: StrategyBuses): boolean {
    this.ctx = ctx;
    const loopBus = ctx.createGain();
    loopBus.gain.value = SNOW_OUTPUT_GAIN;
    loopBus.connect(buses.body);
    const bedBus = ctx.createGain();
    bedBus.gain.value = SNOW_BED_GAIN;
    bedBus.connect(buses.beds);
    const shotBus = ctx.createGain();
    shotBus.gain.value = SNOW_OUTPUT_GAIN;
    shotBus.connect(buses.accents);
    this.loopBus = loopBus;
    this.bedBus = bedBus;
    this.shotBus = shotBus;
    const load = loadSnowBank(ctx).then(
      (buffer) => {
        if (!this.disposed) this.attachBuffer(buffer);
      },
      (error) => {
        console.warn("[elcamoso] Snowmobile bank unavailable", error);
        if (!this.disposed) this.startFallback();
      },
    );
    void load.finally(() => this.resolveReady());
    // A stalled fetch (weak in-car LTE) must never leave the drive silent.
    this.fallbackTimer = setTimeout(() => {
      this.fallbackTimer = null;
      if (!this.buffer && !this.disposed) this.startFallback();
    }, SNOW_FALLBACK_DELAY_MS);
    return true;
  }

  /** Drive+ extras (overrun crackle), same switch as the other combustion engines. */
  setAdvancedTransientsEnabled(enabled: boolean) {
    this.popsEnabled = enabled;
  }

  /** Test hook: use an already decoded bank. */
  attachBuffer(buffer: AudioBuffer) {
    const ctx = this.ctx;
    if (!ctx || this.disposed) return;
    if (this.fallbackTimer) clearTimeout(this.fallbackTimer);
    this.fallbackTimer = null;
    this.buffer = buffer;
    // The loops only start from update(); before the first tick start the idle now so the
    // sled never sits silent on a running context.
    if (!this.lastState) this.updateLoops(this.rpm, ctx.currentTime, 0);
  }

  private startFallback() {
    if (this.fallbackActive || this.disposed) return;
    this.fallbackActive = true;
    this.onFallback?.();
  }

  getDiagnostics(): SnowmobileDiagnostics {
    return {
      ready: Boolean(this.buffer),
      fallback: this.fallbackActive,
      rpm: this.rpm,
      demand: this.demand,
      loads: { ...this.loads },
      activePoints: [...this.points.keys()].map((i) => SNOW_RPM_POINTS[i] ?? 0),
      liveSources:
        [...this.points.values()].reduce((n, p) => n + Object.keys(p.loads).length, 0) +
        this.beds.size +
        this.live.size,
      oneShotsFired: this.oneShotsFired,
      recentOneShots: [...this.shotLog],
    };
  }

  update(state: DriveState, t: number) {
    const ctx = this.ctx;
    if (!ctx || this.disposed) return;
    const dt = this.lastT === null ? 1 / 60 : Math.min(0.25, Math.max(0.001, t - this.lastT));
    this.lastT = t;
    const speedKmh = state.speed * 3.6;
    const out = stepSnowCvt(this.cvt, { speedKmh, accel: snowAccelOf(state), dt });
    this.loads = out.loads;
    this.rpm = out.rpm;
    this.demand = out.u;
    if (this.buffer) this.updateLoops(out.rpm, t, speedKmh);
    if (this.buffer) {
      if (out.engage && t >= this.engageCooldownUntil) {
        this.fire(audioRandom() < 0.5 ? "engage1" : "engage2", t, 0.9, 1);
        this.engageCooldownUntil = t + ENGAGE_COOLDOWN_S;
      }
      if (out.lift && this.popsEnabled && t >= this.crackleCooldownUntil && audioRandom() < 0.65) {
        const id = ["crackle1", "crackle2", "crackle3"][Math.floor(audioRandom() * 3)]!;
        this.fire(id, t + 0.03, 0.55 + 0.25 * audioRandom(), 0.94 + 0.12 * audioRandom());
        this.crackleCooldownUntil = t + CRACKLE_COOLDOWN_S;
      }
    }
    this.lastState = state;
  }

  private fire(id: string, at: number, level: number, rate: number) {
    const ctx = this.ctx;
    const buffer = this.buffer;
    const def = snowOneShot(id);
    if (!ctx || !buffer || !def || !this.shotBus) return;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = level * 10 ** (def.gainDb / 20);
    src.connect(g);
    g.connect(this.shotBus);
    const when = Math.max(at, ctx.currentTime);
    src.start(when, def.start, def.duration);
    this.live.add(src);
    src.onended = () => {
      this.live.delete(src);
      src.disconnect();
      g.disconnect();
    };
    this.oneShotsFired += 1;
    this.shotLog.push(id + "@" + when.toFixed(2));
    if (this.shotLog.length > 40) this.shotLog.shift();
  }

  private rateFor(voice: { rpm: number; aligned: boolean }, rpm: number) {
    return voice.aligned ? rpm / voice.rpm : snowLoopRate(rpm, voice.rpm);
  }

  private updateLoops(rpm: number, t: number, speedKmh: number) {
    const ctx = this.ctx!;
    if (!this.clockReady) {
      this.clock = new CoyoteCrankClock(this.clock.targetRpm, ctx.currentTime, ctx.sampleRate);
      this.clockReady = true;
    }
    const at = this.clock.snap(Math.max(t, ctx.currentTime));
    // One rpm automation for every voice (and the crank clock mirroring it), so aligned
    // voices advance in lockstep. Retarget only on a real change.
    const retarget = Math.abs(rpm - this.clock.targetRpm) > this.clock.targetRpm * 0.0008;
    if (retarget) this.clock.glide(at, rpm, RATE_TAU_S);
    const weights = snowRpmWeights(rpm, this.loads);
    const wanted = new Map(weights.map((w) => [w.index, w.weight]));
    for (const w of weights) {
      if (!this.points.has(w.index) && w.weight > 0.002) this.startPoint(w.index);
    }
    for (const [index, voice] of this.points) {
      const weight = wanted.get(index) ?? 0;
      voice.lastWeight = setParam(voice.out.gain, weight, t, 0.04, voice.lastWeight, 0.004);
      const rate = this.rateFor(voice, rpm);
      for (const load of SNOW_LOADS) {
        const w = this.loads[load];
        let lv = voice.loads[load];
        if (!lv && w > 0.01 && weight > 0.002) lv = this.startLoad(voice, load, at);
        if (!lv) continue;
        if (retarget) lv.src.playbackRate.setTargetAtTime(rate, at, RATE_TAU_S);
        lv.lastGain = setParam(lv.gain.gain, w, t, 0.03, lv.lastGain, 0.004);
        if (w <= 0.003) {
          lv.quietSince ??= t;
          if (t - lv.quietSince > 0.5) this.stopLoad(voice, load, t);
        } else {
          lv.quietSince = null;
        }
      }
      if (weight <= 0.002) {
        voice.idleSince ??= t;
        if (t - voice.idleSince > 0.5) this.stopPoint(index, t);
      } else {
        voice.idleSince = null;
      }
    }
    this.updateBeds(speedKmh, t, at);
  }

  private startPoint(index: number) {
    const ctx = this.ctx!;
    const rpmNominal = SNOW_RPM_POINTS[index];
    if (rpmNominal === undefined || !this.loopBus) return;
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(this.loopBus);
    const ref = snowLoopFor(index, "light")!;
    this.points.set(index, {
      index,
      rpm: ref.rpm,
      aligned: snowPointAligned(index),
      phase: audioRandom(),
      out,
      loads: {},
      lastWeight: 0,
      idleSince: null,
    });
  }

  private startLoad(voice: PointVoice, load: SnowLoad, t: number): LoadVoice | undefined {
    const ctx = this.ctx!;
    const buffer = this.buffer!;
    const def = snowLoopFor(voice.index, load);
    const ref = snowLoopFor(voice.index, "light");
    if (!def || !ref) return undefined;
    // 'over' falls back to the light loop at idle points: share that source
    const existing = voice.loads[load];
    if (existing) return existing;
    const at = Math.max(t, ctx.currentTime);
    // Aligned points start on the shared crank clock (same cycle and crank angle as every
    // other voice); idle points keep one random phase for all their loads.
    const phaseFrac = voice.aligned
      ? snowAlignedOffset(ref, this.clock.cycles(at)) / (ref.end - ref.start)
      : voice.phase;
    const rateNow = this.rateFor(voice, this.clock.value(at));
    const rate = this.rateFor(voice, this.clock.targetRpm);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.loopStart = def.start;
    src.loopEnd = def.end;
    src.playbackRate.value = rateNow;
    if (Math.abs(rate - rateNow) > 1e-6) src.playbackRate.setTargetAtTime(rate, at, RATE_TAU_S);
    const gain = ctx.createGain();
    gain.gain.value = this.loads[load];
    src.connect(gain);
    gain.connect(voice.out);
    src.start(at, def.start + phaseFrac * (def.end - def.start));
    const lv: LoadVoice = { src, gain, lastGain: this.loads[load], quietSince: null };
    voice.loads[load] = lv;
    return lv;
  }

  private stopLoad(voice: PointVoice, load: SnowLoad, t: number) {
    const lv = voice.loads[load];
    if (!lv) return;
    delete voice.loads[load];
    lv.src.onended = () => {
      lv.src.disconnect();
      lv.gain.disconnect();
    };
    try {
      lv.src.stop(t + 0.05);
    } catch {
      /* already stopped */
    }
  }

  private stopPoint(index: number, t: number) {
    const voice = this.points.get(index);
    if (!voice) return;
    this.points.delete(index);
    const loads = Object.entries(voice.loads) as [SnowLoad, LoadVoice][];
    let pending = loads.length;
    if (pending === 0) voice.out.disconnect();
    for (const [, lv] of loads) {
      // Disconnect on the audio clock (onended), never a wall-clock timer.
      lv.src.onended = () => {
        lv.src.disconnect();
        lv.gain.disconnect();
        pending -= 1;
        if (pending === 0) voice.out.disconnect();
      };
      try {
        lv.src.stop(t + 0.05);
      } catch {
        /* already stopped */
      }
    }
  }

  private updateBeds(speedKmh: number, t: number, at: number) {
    const ctx = this.ctx!;
    const buffer = this.buffer!;
    const level = snowBedLevel(speedKmh);
    const weights = level > 0.002 ? snowBedWeights(speedKmh) : [];
    const wanted = new Map(weights.map((w) => [w.index, w]));
    for (const w of weights) {
      if (this.beds.has(w.index) || w.weight < 0.01) continue;
      const def = SNOW_BEDS[w.index];
      if (!def || !this.bedBus) continue;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.loopStart = def.start;
      src.loopEnd = def.end;
      src.playbackRate.value = w.rate;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(gain);
      gain.connect(this.bedBus);
      src.start(Math.max(t, ctx.currentTime), def.start + audioRandom() * (def.end - def.start));
      this.beds.set(w.index, {
        index: w.index,
        src,
        gain,
        lastGain: 0,
        lastRate: w.rate,
        quietSince: null,
      });
    }
    for (const [index, bed] of this.beds) {
      const w = wanted.get(index);
      const target = w ? w.weight * level : 0;
      bed.lastGain = setParam(bed.gain.gain, target, t, 0.12, bed.lastGain, 0.003);
      if (w && Math.abs(w.rate - bed.lastRate) > 0.004) {
        bed.src.playbackRate.setTargetAtTime(w.rate, at, 0.15);
        bed.lastRate = w.rate;
      }
      if (target <= 0.002) {
        bed.quietSince ??= t;
        if (t - bed.quietSince > 0.8) {
          this.beds.delete(index);
          bed.src.onended = () => {
            bed.src.disconnect();
            bed.gain.disconnect();
          };
          try {
            bed.src.stop(t + 0.05);
          } catch {
            /* already stopped */
          }
        }
      } else {
        bed.quietSince = null;
      }
    }
  }

  dispose() {
    this.disposed = true;
    if (this.fallbackTimer) clearTimeout(this.fallbackTimer);
    this.fallbackTimer = null;
    const stop = (s: AudioScheduledSourceNode) => {
      try {
        s.stop();
      } catch {
        /* already stopped */
      }
    };
    for (const voice of this.points.values()) {
      for (const lv of Object.values(voice.loads)) if (lv) stop(lv.src);
    }
    for (const bed of this.beds.values()) stop(bed.src);
    this.live.forEach(stop);
    this.points.clear();
    this.beds.clear();
    this.live.clear();
    this.loopBus?.disconnect();
    this.bedBus?.disconnect();
    this.shotBus?.disconnect();
    this.buffer = null;
  }
}

export function isSnowmobileLoopProfileId(profileId: string | null | undefined): boolean {
  return profileId === "snowmobile";
}
