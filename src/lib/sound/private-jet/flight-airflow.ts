/**
 * A quiet, continuous airframe layer on top of the existing aircraft alias.
 * The alias engine, its samples, gear shifts and the parked check sequence are
 * intentionally untouched. No new tonal alerts, events or shared RNG draws.
 */
import type { DriveState } from "@/lib/drive/model";

export interface FlightAirflowStyle {
  level: number;
  lowpassBaseHz: number;
  lowpassRangeHz: number;
  seed: number;
}

/** Business jet: soft airframe wash. Turbine Jet: a little more thrust texture. */
export const PRIVATE_JET_FLIGHT_AIRFLOW: FlightAirflowStyle = {
  level: 0.9,
  lowpassBaseHz: 580,
  lowpassRangeHz: 1050,
  seed: 0x7e72a1,
};
export const TURBINE_JET_FLIGHT_AIRFLOW: FlightAirflowStyle = {
  level: 1.15,
  lowpassBaseHz: 700,
  lowpassRangeHz: 1350,
  seed: 0x3ed1a2,
};

export interface FlightAirflowFrame {
  gain: number;
  lowpassHz: number;
  spool: number;
}

const clamp = (v: number, max = 1) => Math.max(0, Math.min(max, Number.isFinite(v) ? v : 0));
const smoothstep = (v: number) => {
  const x = clamp(v);
  return x * x * (3 - 2 * x);
};
const follow = (value: number, target: number, dt: number, tau: number) =>
  value + (target - value) * (1 - Math.exp(-dt / tau));

/**
 * Speed creates a smooth airframe wash, while acceleration and demand control
 * thrust. Slower release gives a turbine-like tail without adding an engine
 * rev or implying a measured vehicle RPM. Slow variation is bounded and
 * affects only this auxiliary layer (never the underlying raw engine pitch).
 */
export function createFlightAirflowModel(style: FlightAirflowStyle) {
  let spool = 0;
  let amount = 0;
  let speed = 0;
  let phase = 0;
  return {
    step(state: DriveState, dt: number): FlightAirflowFrame {
      dt = clamp(dt, 0.25);
      phase += dt;
      const kmh = clamp(state.speed * 3.6, 220);
      const moving = smoothstep((kmh - 2) / 14);
      speed = follow(speed, kmh, dt, kmh > speed ? 0.65 : 1.55);
      const n = clamp(speed / 145);
      const demand = clamp(state.powertrain?.driverDemand ?? state.throttle);
      const acc = state.accelerationEstimated ?? state.acceleration;
      const pull = smoothstep((acc - 0.05) / 1.8);
      const regen = clamp(state.regen);
      const thrust = moving * demand * (0.18 + 0.82 * pull) * (1 - regen);
      spool = follow(spool, thrust, dt, thrust > spool ? 0.8 : 2);
      const target = moving * style.level * (0.012 + 0.055 * n + 0.12 * spool * (0.48 + 0.52 * n));
      amount = follow(amount, target, dt, target > amount ? 0.65 : 1.55);
      if (target === 0 && amount < 0.00015) amount = 0;

      // About ±5%, multi-second non-coincident waves. No short metronomic pulse.
      const variation =
        1 +
        0.031 * Math.sin((phase * 2 * Math.PI) / 13.7) +
        0.019 * Math.sin((phase * 2 * Math.PI) / 21.3 + 0.8);
      return {
        gain: amount * variation,
        lowpassHz:
          style.lowpassBaseHz +
          style.lowpassRangeHz *
            clamp(0.55 * n + 0.45 * spool) *
            (1 + 0.018 * Math.sin((phase * 2 * Math.PI) / 18.1)),
        spool,
      };
    },
  };
}

export interface FlightAirflowVoice {
  update(state: DriveState, t: number): void;
  diagnostics(): FlightAirflowFrame & { connected: boolean };
  dispose(): void;
}

/** A local seeded buffer, two filters and a gain. No audio worklet or extra synth. */
export function createFlightAirflowVoice(
  ctx: BaseAudioContext,
  destination: AudioNode,
  style: FlightAirflowStyle,
): FlightAirflowVoice {
  const sr = ctx.sampleRate;
  const length = Math.floor(sr * 5.3);
  const fade = Math.floor(sr * 0.08);
  const noise = new Float32Array(length + fade);
  let seed = style.seed >>> 0;
  let lp = 0;
  for (let i = 0; i < noise.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = (seed / 0x100000000) * 2 - 1;
    lp = 0.88 * lp + 0.12 * white;
    noise[i] = 0.65 * lp + 0.2 * white;
  }
  const buffer = ctx.createBuffer(1, length, sr);
  const samples = buffer.getChannelData(0);
  samples.set(noise.subarray(0, length));
  // Blend a continuation of the tail into the beginning instead of resetting
  // the noise state at the loop point. Equal gain avoids a seam accent.
  for (let i = 0; i < fade; i++) {
    const mix = i / fade;
    samples[i] = noise[length + i]! * (1 - mix) + noise[i]! * mix;
  }

  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 140;
  hp.Q.value = 0.55;
  const air = ctx.createBiquadFilter();
  air.type = "lowpass";
  air.frequency.value = style.lowpassBaseHz;
  air.Q.value = 0.55;
  const out = ctx.createGain();
  out.gain.value = 0;
  src.connect(hp);
  hp.connect(air);
  air.connect(out);
  out.connect(destination);
  src.start();

  const model = createFlightAirflowModel(style);
  const park = !(globalThis as { __ELC_JET_NO_BRANCH_PARK?: boolean }).__ELC_JET_NO_BRANCH_PARK;
  let connected = true;
  let lastT: number | null = null;
  let quietFor = 0;
  let disposed = false;
  let frame: FlightAirflowFrame = { gain: 0, lowpassHz: style.lowpassBaseHz, spool: 0 };
  const setConnected = (on: boolean) => {
    if (!park || on === connected) return;
    connected = on;
    try {
      if (on) out.connect(destination);
      else out.disconnect();
    } catch {
      /* closed context */
    }
  };
  return {
    update(state, t) {
      if (disposed) return;
      const dt = lastT === null ? 0 : clamp(t - lastT, 0.25);
      lastT = t;
      frame = model.step(state, dt);
      quietFor = frame.gain === 0 ? quietFor + dt : 0;
      setConnected(quietFor < 0.6);
      out.gain.setTargetAtTime(frame.gain, t, 0.12);
      air.frequency.setTargetAtTime(frame.lowpassHz, t, 0.2);
    },
    diagnostics: () => ({ ...frame, connected }),
    dispose() {
      if (disposed) return;
      disposed = true;
      try {
        const t = ctx.currentTime;
        out.gain.setTargetAtTime(0, t, 0.05);
        src.stop(t + 0.3);
      } catch {
        /* closed context */
      }
      setTimeout(() => {
        for (const n of [src, hp, air, out]) {
          try {
            n.disconnect();
          } catch {
            /* already disconnected */
          }
        }
      }, 400);
    },
  };
}
