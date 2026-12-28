/**
 * Time Machine: continuous temporal field, glass shimmer and clockwork escapement.
 * Original procedural effects only. A calm, slowly changing flux stays under the motion
 * response; a rare, broad-band jump arc follows a genuine pull-away, not a brake or
 * a synthetic load spike. No gear events, score or speed target.
 */
import { createBassEnhancer, getBassEnhancerConfig } from "./bass-enhancer";
import { createLiftOffThunder, TIME_MACHINE_LIFTOFF_THUNDER } from "./liftoff-thunder";
import { clamp, smoothstep } from "@/lib/sound/dsp/math";
import { createLoopingNoise, getNoiseBuffer } from "@/lib/sound/dsp/noise";
import { smoothToward, targetParam } from "@/lib/sound/dsp/smoother";
import { audioRandom } from "@/lib/sound/rng";
import type { LayerHandle } from "@/lib/sound/dsp/layers";
import type { MotionFrame } from "@/lib/sound/realism/types";

export interface TimeMachineLayerOpts {
  id: string;
  destination: AudioNode;
  accents?: AudioNode;
  level?: number;
}

type ChronoMotion = Pick<MotionFrame, "accelMps2" | "syntheticLoad" | "throttle" | "speedKmh">;

/** Magnitude-only acceleration is deliberately not used: braking must not charge the arc. */
export function timeMachineLoad(m: ChronoMotion): number {
  const motion = smoothstep(0, 7, m.speedKmh);
  const forward = clamp(m.accelMps2 / 3.8);
  const intent = clamp(m.syntheticLoad * 0.5 + m.throttle * 0.26, 0, 0.3);
  const release = 1 - 0.78 * clamp(-m.accelMps2 / 1.5);
  return clamp((intent * motion + forward * 0.76) * release);
}

/** Sparse mechanical escapement. Its interval never becomes a continuous high-speed buzz. */
export function timeMachineTickRate(speed: number, load: number): number {
  const moving = smoothstep(1, 10, speed);
  return moving * (0.32 + clamp(speed / 145) * 1.3 + clamp(load) * 3.05);
}

/** Slow, non-coincident drift cycles prevent the cruise texture repeating every few seconds. */
export function timeMachineDrift(elapsed: number, phase: number): number {
  return (
    0.48 * Math.sin(elapsed * ((2 * Math.PI) / 13.7) + phase) +
    0.32 * Math.sin(elapsed * ((2 * Math.PI) / 23.9) + phase * 0.57) +
    0.2 * Math.sin(elapsed * ((2 * Math.PI) / 39.1) + phase * 1.31)
  );
}

/** Single-shot, bounded pull-away detection, independent of sample/animation frame rate. */
export function createTimeMachineJumpGate() {
  let armed = false;
  let first = true;
  let quietSince: number | null = null;
  let pull: { time: number; speed: number } | null = null;
  let nextOk = -Infinity;
  let lastTime = -Infinity;
  return (m: Pick<ChronoMotion, "accelMps2" | "speedKmh">, t: number, load: number): number => {
    if (!Number.isFinite(t) || !Number.isFinite(m.accelMps2) || !Number.isFinite(m.speedKmh)) {
      pull = null;
      armed = false;
      quietSince = null;
      return 0;
    }
    if (t <= lastTime || t - lastTime > 1) {
      pull = null;
      quietSince = null;
      armed = false;
    }
    lastTime = t;
    const quiet = m.speedKmh < 5 && Math.abs(m.accelMps2) < 0.35;
    if (quiet) {
      quietSince ??= t;
      if (first || t - quietSince >= 0.7) armed = true;
    } else quietSince = null;
    first = false;
    const pulling = m.speedKmh < 38 && m.accelMps2 > 1.05 && load > 0.29;
    if (!armed || !pulling || t < nextOk) {
      pull = null;
      return 0;
    }
    pull ??= { time: t, speed: m.speedKmh };
    if (t - pull.time < 0.18 || m.speedKmh - pull.speed < 0.7) return 0;
    // One subdued effect per distinct pull-away; no repeated effects during a sustained pull.
    pull = null;
    armed = false;
    nextOk = t + 12;
    return 0.62 + 0.38 * clamp(load);
  };
}

function stopSafe(node: AudioScheduledSourceNode) {
  try {
    node.stop();
  } catch {
    /* already stopped */
  }
}

export function createTimeMachineLayer(
  ctx: BaseAudioContext,
  opts: TimeMachineLayerOpts,
): LayerHandle {
  const level = opts.level ?? 0.95;
  const input = ctx.createGain();
  input.gain.value = 0.0001;
  const output = ctx.createGain();
  output.gain.value = 1;
  input.connect(output);
  const bassCfg = getBassEnhancerConfig("time-machine");
  const bass = bassCfg ? createBassEnhancer(ctx, opts.destination, bassCfg) : null;
  output.connect(bass ? bass.input : opts.destination);
  const thunder = createLiftOffThunder(ctx, input, {
    ...TIME_MACHINE_LIFTOFF_THUNDER,
    level: 0.16,
    cooldownS: 7,
  });
  const accents = ctx.createGain();
  accents.gain.value = 1;
  accents.connect(opts.accents ?? opts.destination);

  // Longer, differently paced noise beds; the spectral center stays out of the whistle range.
  const fluxSrc = createLoopingNoise(ctx, "pink", 0.87, 19.3);
  const fluxBp = ctx.createBiquadFilter();
  fluxBp.type = "bandpass";
  fluxBp.frequency.value = 300;
  fluxBp.Q.value = 0.62;
  const fluxG = ctx.createGain();
  fluxG.gain.value = 0.0001;
  const fluxPan = ctx.createStereoPanner();
  fluxSrc.connect(fluxBp).connect(fluxG).connect(fluxPan).connect(input);

  const rumble = createLoopingNoise(ctx, "brown", 1.03, 23.7);
  const rumbleLp = ctx.createBiquadFilter();
  rumbleLp.type = "lowpass";
  rumbleLp.frequency.value = 118;
  const rumbleG = ctx.createGain();
  rumbleG.gain.value = 0.0001;
  rumble.connect(rumbleLp).connect(rumbleG).connect(input);

  // Deep flux: one warm fundamental plus a softer, independently drifting partial.
  const drone = ctx.createOscillator();
  drone.type = "triangle";
  drone.frequency.value = 48;
  const partial = ctx.createOscillator();
  partial.type = "sine";
  partial.frequency.value = 73;
  const partialG = ctx.createGain();
  partialG.gain.value = 0.36;
  const droneLp = ctx.createBiquadFilter();
  droneLp.type = "lowpass";
  droneLp.frequency.value = 390;
  droneLp.Q.value = 0.68;
  const droneG = ctx.createGain();
  droneG.gain.value = 0.0001;
  drone.connect(droneLp);
  partial.connect(partialG).connect(droneLp);
  droneLp.connect(droneG).connect(input);

  // Crystal wash: breathy filtered air under two inharmonic, quiet glass partials.
  // The wash supplies the rise; the partials are too subdued to become a cabin whistle.
  const crystalAir = createLoopingNoise(ctx, "pink", 0.97, 17.1);
  const crystalBp = ctx.createBiquadFilter();
  crystalBp.type = "bandpass";
  crystalBp.frequency.value = 880;
  crystalBp.Q.value = 1.2;
  const airG = ctx.createGain();
  airG.gain.value = 0.0001;
  const crystalA = ctx.createOscillator();
  crystalA.type = "sine";
  crystalA.frequency.value = 420;
  const crystalB = ctx.createOscillator();
  crystalB.type = "sine";
  crystalB.frequency.value = 690;
  const glassG = ctx.createGain();
  glassG.gain.value = 0.0001;
  const glassUpperG = ctx.createGain();
  glassUpperG.gain.value = 0.22;
  const crystalPan = ctx.createStereoPanner();
  crystalAir.connect(crystalBp).connect(airG).connect(crystalPan);
  crystalA.connect(glassG);
  crystalB.connect(glassUpperG).connect(glassG);
  glassG.connect(crystalPan).connect(input);

  // Short, rounded mechanical clicks (one running noise source, no per-tick allocation).
  const tickSrc = createLoopingNoise(ctx, "white", 1.11, 11.9);
  const tickBp = ctx.createBiquadFilter();
  tickBp.type = "bandpass";
  tickBp.frequency.value = 1500;
  tickBp.Q.value = 2.8;
  const tickLp = ctx.createBiquadFilter();
  tickLp.type = "lowpass";
  tickLp.frequency.value = 2500;
  const tickG = ctx.createGain();
  tickG.gain.value = 0;
  const tickPan = ctx.createStereoPanner();
  tickSrc.connect(tickBp).connect(tickLp).connect(tickG).connect(tickPan).connect(accents);

  const sources: AudioScheduledSourceNode[] = [
    rumble,
    fluxSrc,
    drone,
    partial,
    crystalA,
    crystalB,
    crystalAir,
    tickSrc,
  ];
  sources.forEach((s) => s.start());
  const pink = getNoiseBuffer(ctx, "pink");
  const eventSources = new Set<AudioScheduledSourceNode>();

  function jumpArc(t: number, strength: number) {
    // A soft low resonant sweep, not a chirp; the broad, rising/falling air is the signature.
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(92, t);
    o.frequency.exponentialRampToValueAtTime(285 + audioRandom() * 45, t + 0.32);
    o.frequency.exponentialRampToValueAtTime(73, t + 1.1);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0, t);
    og.gain.linearRampToValueAtTime(0.055 * strength, t + 0.1);
    og.gain.setTargetAtTime(0, t + 0.32, 0.32);
    o.connect(og).connect(accents);
    o.start(t);
    o.stop(t + 2.2);
    eventSources.add(o);
    o.onended = () => {
      eventSources.delete(o);
      o.disconnect();
      og.disconnect();
    };

    const src = ctx.createBufferSource();
    src.buffer = pink;
    src.loop = true;
    src.playbackRate.value = 0.86 + audioRandom() * 0.28;
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 0.58;
    f.frequency.setValueAtTime(340, t);
    f.frequency.exponentialRampToValueAtTime(1840, t + 0.34);
    f.frequency.exponentialRampToValueAtTime(390, t + 1.32);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 3400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.5 * strength, t + 0.12);
    g.gain.setTargetAtTime(0, t + 0.42, 0.4);
    const pan = ctx.createStereoPanner();
    const side = audioRandom() < 0.5 ? -1 : 1;
    pan.pan.setValueAtTime(0.22 * side, t);
    pan.pan.linearRampToValueAtTime(-0.2 * side, t + 1.1);
    src.connect(f).connect(lp).connect(g).connect(pan).connect(accents);
    src.start(t, audioRandom() * 1.4);
    src.stop(t + 2.5);
    eventSources.add(src);
    src.onended = () => {
      eventSources.delete(src);
      src.disconnect();
      f.disconnect();
      lp.disconnect();
      g.disconnect();
      pan.disconnect();
    };
  }

  let muted = false;
  let soloed: boolean | null = null;
  let identity = 1;
  const applyGate = () => {
    output.gain.value = muted || soloed === false ? 0.0001 : identity;
    accents.gain.value = muted || soloed === false ? 0 : identity * level;
  };
  applyGate();

  let disposed = false;
  let load = 0;
  let speed = 0;
  let charge = 0;
  let elapsed = 0;
  const phase = audioRandom() * Math.PI * 2;
  let tickPhase = 0;
  let tickThreshold = 0.8 + audioRandom() * 0.4;
  let tickBeat = 0;
  const jumpGate = createTimeMachineJumpGate();

  return {
    id: opts.id,
    input,
    output,
    update(m, t) {
      if (disposed) return;
      const dt = clamp(m.dt || 1 / 60, 0.001, 0.1);
      elapsed += dt;
      const target = timeMachineLoad(m);
      load = smoothToward(load, target, dt, target > load ? 0.21 : 0.94);
      speed = smoothToward(speed, clamp(m.speedKmh / 145), dt, 0.72);
      charge = smoothToward(
        charge,
        clamp(m.accelMps2 / 3) * smoothstep(0, 10, m.speedKmh),
        dt,
        m.accelMps2 > 0.35 ? 0.48 : 1.9,
      );
      const drift = timeMachineDrift(elapsed, phase);
      const secondDrift = timeMachineDrift(elapsed * 0.81 + 7, phase + 1.4);
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * ((2 * Math.PI) / 5.3) + phase + drift * 1.4);
      const motion = smoothstep(0, 12, m.speedKmh);

      targetParam(input.gain, level, t, 0.36);
      const bed = (0.085 + 0.21 * load + 0.18 * speed) * (1 + 0.16 * drift);
      targetParam(fluxG.gain, bed, t, 0.45);
      targetParam(fluxBp.frequency, 230 + 450 * load + 540 * speed + 55 * drift, t, 0.48);
      targetParam(fluxSrc.playbackRate, 0.85 + 0.13 * speed + 0.025 * drift, t, 1.2);
      fluxPan.pan.setTargetAtTime(0.18 * drift * m.stereoWidth, t, 0.9);
      targetParam(
        rumbleG.gain,
        (0.11 + 0.32 * load + 0.13 * speed) * (1 + 0.12 * secondDrift),
        t,
        0.56,
      );

      const droneHz = 47 + 28 * speed + 19 * load + 1.2 * drift;
      targetParam(drone.frequency, droneHz, t, 0.65);
      targetParam(partial.frequency, droneHz * 1.53 + 0.9 * secondDrift, t, 0.81);
      targetParam(droneLp.frequency, 285 + 300 * speed + 330 * load, t, 0.65);
      targetParam(droneG.gain, (0.068 + 0.13 * load + 0.12 * speed) * (1 + 0.11 * drift), t, 0.55);
      targetParam(partialG.gain, 0.29 + 0.13 * pulse + 0.04 * speed, t, 0.85);

      const crystalHz = 420 + 550 * speed + 130 * charge + 13 * secondDrift;
      targetParam(crystalA.frequency, crystalHz, t, 1.0);
      targetParam(crystalB.frequency, crystalHz * 1.67 + 11 * drift, t, 1.2);
      targetParam(
        crystalBp.frequency,
        690 + 1100 * speed + 550 * charge + 75 * secondDrift,
        t,
        0.9,
      );
      const veil = 0.66 + 0.19 * pulse + 0.15 * drift;
      targetParam(airG.gain, (0.018 + 0.095 * speed + 0.1 * charge) * veil * motion, t, 0.8);
      targetParam(glassG.gain, (0.001 + 0.018 * speed + 0.02 * charge) * veil * motion, t, 0.92);
      crystalPan.pan.setTargetAtTime(-0.16 * secondDrift * m.stereoWidth, t, 1.2);
      bass?.setDrive(load * 0.75, thunder.update(target, m.speedMps, t) * 0.4, t);

      // Integrate cadence instead of making every frame noisy. Stronger movement tightens
      // the escapement, and the slight alternating attack gives a clockwork character.
      tickPhase += timeMachineTickRate(speed * 145, load) * dt;
      if (tickPhase >= tickThreshold) {
        tickPhase -= tickThreshold;
        tickThreshold = 0.86 + 0.36 * audioRandom();
        tickBeat += 1;
        const accent = tickBeat % 2 === 0 ? 1 : 0.69;
        const a =
          (0.06 + 0.105 * speed + 0.13 * load) * accent * (0.74 + 0.26 * audioRandom()) * motion;
        tickG.gain.cancelScheduledValues(t);
        tickG.gain.setValueAtTime(0, t);
        tickG.gain.linearRampToValueAtTime(a, t + 0.005);
        tickG.gain.setTargetAtTime(0, t + 0.009, 0.012 + audioRandom() * 0.009);
        tickBp.frequency.setValueAtTime(1180 + 420 * speed + 260 * audioRandom(), t);
        tickPan.pan.setValueAtTime((tickBeat % 2 === 0 ? -0.18 : 0.18) * m.stereoWidth, t);
      }
      if (m.speedKmh < 1) tickPhase = Math.min(tickPhase, 0.35);
      const jump = jumpGate(m, t, target);
      if (jump > 0) jumpArc(t, jump);
    },
    dispose() {
      disposed = true;
      sources.forEach(stopSafe);
      eventSources.forEach(stopSafe);
      output.disconnect();
      accents.disconnect();
      bass?.dispose();
    },
    setMuted(v) {
      muted = v;
      applyGate();
    },
    setSoloed(v) {
      soloed = v;
      applyGate();
    },
    setIdentityGain(gain, audioTime, tau) {
      identity = clamp(gain, 0.0001, 1.35);
      if (!muted && soloed !== false) {
        targetParam(output.gain, identity, audioTime, tau);
        targetParam(accents.gain, identity * level, audioTime, tau);
      }
    },
  };
}
