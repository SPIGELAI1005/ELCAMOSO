/**
 * Pure control model for the Snowmobile loop bank (no Web Audio here).
 *
 * Snowmobile CVT sound, adapted for an EV's speed and acceleration signals:
 *   - parked: idle burble; throttle raises rpm toward the clutch slip point;
 *   - launch: a short clutch grab, then a gradual speed-dependent rise under load;
 *   - cruise: engine pitch increases more slowly with speed and sits below the pull band;
 *   - lift: the note drops to closed-throttle engine braking before settling back to idle.
 * The upper band is reserved for a sustained pull at higher speed, not the initial launch.
 * Inputs are the same drive-state fields every gearless profile gets: speed and acceleration
 * (measured, or the GPS estimate in the car where the measured value is always 0).
 */
import bankData from "./snowmobile-v1-bank.json";
import type { DriveState } from "@/lib/drive/model";

export type SnowLoad = "light" | "on" | "over";
export const SNOW_LOADS: readonly SnowLoad[] = ["light", "on", "over"];

export interface SnowLoadWeights {
  light: number;
  on: number;
  over: number;
}

export interface SnowLoopDef {
  id: string;
  load: SnowLoad;
  rpm: number;
  rpmNominal: number;
  cycles: number;
  start: number;
  end: number;
}

export interface SnowBedDef {
  id: string;
  speedKmh: number;
  start: number;
  end: number;
}

export interface SnowOneShotDef {
  id: string;
  start: number;
  duration: number;
  gainDb: number;
}

export const SNOW_BANK_URL = "/sample-packs/recorded/snowmobile-v1/snowmobile_v1_bank.m4a";
export const SNOW_BANK_VERSION: string = bankData.version;
export const SNOW_LOOPS: readonly SnowLoopDef[] = bankData.loops.map((l) => ({
  id: l.id,
  load: l.load as SnowLoad,
  rpm: l.rpm,
  rpmNominal: l.rpmNominal,
  cycles: l.cycles,
  start: l.start,
  end: l.end,
}));
export const SNOW_BEDS: readonly SnowBedDef[] = bankData.beds.map((b) => ({
  id: b.id,
  speedKmh: b.speedKmh,
  start: b.start,
  end: b.end,
}));
export const SNOW_ONESHOTS: readonly SnowOneShotDef[] = bankData.oneshots.map((o) => ({
  id: o.id,
  start: o.start,
  duration: o.duration,
  gainDb: o.gainDb ?? 0,
}));
export const SNOW_RPM_POINTS: readonly number[] = [
  ...new Set(SNOW_LOOPS.map((l) => l.rpmNominal)),
].sort((a, b) => a - b);
export const SNOW_ALIGNED_FROM_RPM: number = bankData.alignedFromRpm;
const GAP_CORRELATION = bankData.gapCorrelation as Record<string, Record<string, number>>;

export const SNOW_IDLE_RPM = SNOW_RPM_POINTS[0] ?? 1900;
export const SNOW_MAX_RPM = SNOW_RPM_POINTS[SNOW_RPM_POINTS.length - 1] ?? 8200;
/** Primary clutch engagement rpm (the engine revs to here, then the belt grabs). */
export const SNOW_ENGAGE_RPM = 3700;
/** Power-band rpm at the top of a high-speed pull. */
export const SNOW_PEAK_RPM = 8000;

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const smoothstep = (v: number) => {
  const x = clamp(v);
  return x * x * (3 - 2 * x);
};

export function snowPointAligned(index: number): boolean {
  const rpm = SNOW_RPM_POINTS[index];
  return rpm !== undefined && rpm >= SNOW_ALIGNED_FROM_RPM;
}

export function snowLoopFor(index: number, load: SnowLoad): SnowLoopDef | null {
  const rpm = SNOW_RPM_POINTS[index];
  if (rpm === undefined) return null;
  return (
    SNOW_LOOPS.find((l) => l.rpmNominal === rpm && l.load === load) ??
    SNOW_LOOPS.find((l) => l.rpmNominal === rpm && l.load === "light") ??
    null
  );
}

export function snowOneShot(id: string): SnowOneShotDef | null {
  return SNOW_ONESHOTS.find((o) => o.id === id) ?? null;
}

/** Loop offset (s from loopStart) so an aligned loop sits on the shared crank clock. */
export function snowAlignedOffset(loop: SnowLoopDef, crankCycles: number): number {
  const cyc = Math.max(1, loop.cycles);
  const within = ((crankCycles % cyc) + cyc) % cyc;
  return (within / cyc) * (loop.end - loop.start);
}

export function snowLoopRate(rpm: number, loopRpm: number): number {
  return clamp(rpm / loopRpm, 0.5, 2);
}

function gapCorrelation(index: number, loads: SnowLoadWeights): number {
  const rpm = SNOW_RPM_POINTS[index];
  const g = rpm === undefined ? undefined : GAP_CORRELATION[String(rpm)];
  if (!g) return 1;
  const sum = loads.light + loads.on + loads.over || 1;
  return clamp(
    ((g["light"] ?? 1) * loads.light + (g["on"] ?? 1) * loads.on + (g["over"] ?? 1) * loads.over) /
      sum,
  );
}

export interface SnowPointWeight {
  index: number;
  weight: number;
}

/**
 * The two neighbouring rpm points around rpm on a log-rpm axis. Between two crank-aligned
 * points the raised-cosine morph is normalised to the pair's measured correlation (constant
 * level); at idle, where loops are not aligned, it is equal-power.
 */
export function snowRpmWeights(rpm: number, loads?: SnowLoadWeights): SnowPointWeight[] {
  const pts = SNOW_RPM_POINTS;
  const r = clamp(rpm, pts[0]!, pts[pts.length - 1]!);
  for (let i = 0; i < pts.length - 1; i += 1) {
    const lo = pts[i]!;
    const hi = pts[i + 1]!;
    if (r <= hi) {
      const x = Math.log(r / lo) / Math.log(hi / lo);
      if (x <= 0.0005) return [{ index: i, weight: 1 }];
      if (x >= 0.9995) return [{ index: i + 1, weight: 1 }];
      if (snowPointAligned(i) && snowPointAligned(i + 1)) {
        const b = Math.sin((x * Math.PI) / 2) ** 2;
        const a = 1 - b;
        const rho = gapCorrelation(i, loads ?? { light: 1, on: 0, over: 0 });
        const norm = Math.sqrt(a * a + b * b + 2 * rho * a * b);
        return [
          { index: i, weight: a / norm },
          { index: i + 1, weight: b / norm },
        ];
      }
      return [
        { index: i, weight: Math.cos((x * Math.PI) / 2) },
        { index: i + 1, weight: Math.sin((x * Math.PI) / 2) },
      ];
    }
  }
  return [{ index: pts.length - 1, weight: 1 }];
}

/* ---------------------------------------------------------------- track / snow beds */

export const SNOW_BED_SPEEDS: readonly number[] = SNOW_BEDS.map((b) => b.speedKmh);

export interface SnowBedWeight {
  index: number;
  weight: number;
  /** playback rate: lug rate and sprocket whine scale with speed */
  rate: number;
}

/** Overall bed level 0..1 vs speed: silent parked, full by ~20 km/h, then the loops carry it. */
export function snowBedLevel(speedKmh: number): number {
  if (speedKmh <= 1.5) return 0;
  const lowest = SNOW_BED_SPEEDS[0] ?? 20;
  const ramp = smoothstep((speedKmh - 1.5) / 9);
  return ramp * (speedKmh < lowest ? (speedKmh / lowest) ** 1.1 : 1);
}

/** Two neighbouring speed beds on a log axis (equal power: the beds are noise-like). */
export function snowBedWeights(speedKmh: number): SnowBedWeight[] {
  const pts = SNOW_BED_SPEEDS;
  const rate = (i: number) => clamp(speedKmh / pts[i]!, 0.55, 1.9);
  const v = Math.max(speedKmh, 0.1);
  if (v <= pts[0]!) return [{ index: 0, weight: 1, rate: rate(0) }];
  const last = pts.length - 1;
  if (v >= pts[last]!) return [{ index: last, weight: 1, rate: rate(last) }];
  for (let i = 0; i < last; i += 1) {
    if (v <= pts[i + 1]!) {
      const x = Math.log(v / pts[i]!) / Math.log(pts[i + 1]! / pts[i]!);
      return [
        { index: i, weight: Math.cos((x * Math.PI) / 2), rate: rate(i) },
        { index: i + 1, weight: Math.sin((x * Math.PI) / 2), rate: rate(i + 1) },
      ];
    }
  }
  return [{ index: last, weight: 1, rate: rate(last) }];
}

/* ---------------------------------------------------------------------- CVT model */

export interface SnowCvtInput {
  speedKmh: number;
  /** m/s^2, positive = accelerating (measured, else GPS estimate) */
  accel: number;
  dt: number;
}

export interface SnowCvtState {
  /** smoothed driver demand 0..1 */
  u: number;
  /** smoothed acceleration (m/s^2) */
  accel: number;
  /** engine rpm (before the engagement dip) */
  rpm: number;
  engaged: boolean;
  /** Time since the clutch grabbed the belt; Infinity before the first engagement. */
  clutchGrabAge: number;
  /** Small transient load when the belt takes up, not a stepped gear change. */
  clutchGrabDepth: number;
  /** Elapsed control time, wrapped at a common period for the two cruise variations. */
  cruiseTime: number;
}

export interface SnowCvtOutput {
  rpm: number;
  u: number;
  loads: SnowLoadWeights;
  /** the belt just grabbed under power */
  engage: boolean;
  /** throttle just closed at high rpm (overrun crackle candidate) */
  lift: boolean;
}

export function createSnowCvt(): SnowCvtState {
  return {
    u: 0,
    accel: 0,
    rpm: SNOW_IDLE_RPM,
    engaged: false,
    clutchGrabAge: Infinity,
    clutchGrabDepth: 0,
    cruiseTime: 0,
  };
}

/** The accel the model should use: measured when present, else the car's GPS estimate. */
export function snowAccelOf(state: DriveState): number {
  const measured = state.acceleration;
  if (Math.abs(measured) > 0.05) return measured;
  return state.accelerationEstimated ?? measured;
}

/** Driver demand 0..1 from speed and acceleration (instantaneous, before smoothing). */
export function snowDemand(speedKmh: number, accel: number): number {
  // dead band: GPS-derived acceleration is noisy, small wobble must not move the engine
  const push = clamp((accel - 0.25) / 1.75);
  const lift = smoothstep((-accel - 0.35) / 0.9);
  if (speedKmh < 3) return push > 0.1 ? clamp(0.3 + 0.9 * push) : 0;
  const hold = 0.26 + 0.2 * smoothstep(speedKmh / 90);
  return clamp(hold + 0.8 * push) * (1 - lift);
}

/** Engine rpm the CVT settles at for a demand and speed (before smoothing). */
export function snowRpmTarget(u: number, speedKmh: number): number {
  const speedN = clamp(speedKmh / 100);
  // standstill / slip: revs towards the engagement rpm with throttle
  const slip =
    SNOW_IDLE_RPM + (SNOW_ENGAGE_RPM + 700 * u - SNOW_IDLE_RPM) * smoothstep((u - 0.1) / 0.45);
  // At ~30 km/h the sled is still in the midrange even at full demand. Let
  // the available pull band open out toward 100 km/h rather than peaking at launch.
  const ceiling = 4700 + (SNOW_PEAK_RPM - 4700) * smoothstep((speedKmh - 16) / 84);
  const cruise = 3500 + 2350 * speedN;
  const pull = smoothstep((u - 0.32) / 0.68);
  const power = cruise + (ceiling - cruise) * pull;
  // Closed throttle while rolling: engine braking, the CVT backshifts as speed falls.
  const coast = 3200 + 1500 * speedN ** 0.8;
  const engagedRpm = coast + (power - coast) * smoothstep(u / 0.25);
  const rolling = smoothstep((speedKmh - 2) / 12);
  let rpm = slip + (engagedRpm - slip) * rolling;
  // clutch lets go at low speed with no throttle: back to idle
  if (u < 0.15) {
    const toIdle = smoothstep((12 - speedKmh) / 8) * (1 - smoothstep(u / 0.15));
    rpm += (SNOW_IDLE_RPM - rpm) * toIdle;
  }
  return clamp(rpm, SNOW_IDLE_RPM, SNOW_MAX_RPM * 1.02);
}

export function snowLoadTargets(u: number, speedKmh: number, rpm: number): SnowLoadWeights {
  // Reserve the sustained, raspy load loop for harder acceleration at speed.
  // Leave some bite on takeoff, and return toward the softer light loop on cruise.
  const speedColor = 0.32 + 0.68 * smoothstep((speedKmh - 12) / 66);
  const on = smoothstep((u - 0.44) / 0.56) * speedColor;
  const rolling = smoothstep((speedKmh - 6) / 6);
  const aboveIdle = smoothstep((rpm - 2900) / 500);
  const closed = smoothstep((0.12 - u) / 0.1);
  const over = clamp(rolling * aboveIdle * closed * (1 - on));
  return { on: (1 - over) * on, over, light: (1 - over) * (1 - on) };
}

export function stepSnowCvt(s: SnowCvtState, input: SnowCvtInput): SnowCvtOutput {
  const dt = clamp(input.dt, 0.001, 0.25);
  s.accel += (input.accel - s.accel) * (1 - Math.exp(-dt / 0.25));
  const uRaw = snowDemand(input.speedKmh, s.accel);
  const uPrev = s.u;
  s.u += (uRaw - s.u) * (1 - Math.exp(-dt / (uRaw > s.u ? 0.1 : 0.22)));

  const wasEngaged = s.engaged;
  if (!s.engaged && input.speedKmh > 2.5) s.engaged = true;
  if (s.engaged && input.speedKmh < 1 && s.u < 0.2) s.engaged = false;
  const engage = !wasEngaged && s.engaged && s.u > 0.35;
  if (engage) {
    s.clutchGrabAge = 0;
    s.clutchGrabDepth = 90 + 100 * s.u;
  } else {
    s.clutchGrabAge += dt;
  }

  s.cruiseTime = (s.cruiseTime + dt) % 20;
  // Tiny CVT drift at steady cruise, not a repeating, audible pitch sweep.
  // Both phases wrap continuously at 20 seconds; park, hard pulls and lift stay clean.
  const cruiseWeight =
    smoothstep((input.speedKmh - 12) / 26) *
    smoothstep((s.u - 0.15) / 0.16) *
    (1 - smoothstep((s.u - 0.46) / 0.26)) *
    (1 - smoothstep((Math.abs(s.accel) - 0.2) / 0.75));
  const phase = (2 * Math.PI * s.cruiseTime) / 20;
  const drift = cruiseWeight * (34 * Math.sin(7 * phase) + 14 * Math.sin(13 * phase + 1.1));
  const target = snowRpmTarget(s.u, input.speedKmh) + drift;
  const strong = s.u > 0.7;
  const tau = target > s.rpm ? (strong ? 0.1 : 0.16) : 0.4;
  s.rpm += (target - s.rpm) * (1 - Math.exp(-dt / tau));

  // Apply the belt load over a few audio frames instead of a sudden electronic pitch drop.
  const age = s.clutchGrabAge;
  const sag = s.clutchGrabDepth * (1 - Math.exp(-age / 0.028)) * Math.exp(-age / 0.15);
  const rpm = clamp(s.rpm - sag, SNOW_IDLE_RPM * 0.95, SNOW_MAX_RPM * 1.03);
  const lift = uPrev > 0.5 && s.u <= 0.5 && uRaw < 0.15 && s.rpm > 5000;
  return { rpm, u: s.u, loads: snowLoadTargets(s.u, input.speedKmh, s.rpm), engage, lift };
}

/** Seam blend length after decoding (seconds): same method as the Coyote bank. */
export const SNOW_SEAM_BLEND_S = 0.012;

export function blendSnowLoopSeams(
  data: Float32Array,
  sampleRate: number,
  defs: readonly { start: number; end: number }[] = [...SNOW_LOOPS, ...SNOW_BEDS],
) {
  const f = Math.max(8, Math.round(SNOW_SEAM_BLEND_S * sampleRate));
  for (const loop of defs) {
    const s = Math.round(loop.start * sampleRate);
    const e = Math.round(loop.end * sampleRate);
    if (s - f < 0 || e > data.length || e - s < 4 * f) continue;
    for (let k = 0; k < f; k += 1) {
      const w = (k + 1) / f;
      const a = data[e - f + k]!;
      const b = data[s - f + k]!;
      data[e - f + k] = a + (b - a) * w;
    }
  }
}
