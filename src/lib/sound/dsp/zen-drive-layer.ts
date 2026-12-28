/**
 * Zen Drive is wind, not an engine or meditation track. Long non-aligned noise
 * loops through broad formants create a breath-like texture without a pitched
 * drone; a slow irregular tide keeps the bed alive at constant speed. A single
 * inharmonic resonance is allowed after a quiet settling period, never on a surge.
 */
import { clamp } from "@/lib/sound/dsp/math";
import { createLoopingNoise, type NoiseColor } from "@/lib/sound/dsp/noise";
import { smoothToward, targetParam } from "@/lib/sound/dsp/smoother";
import { audioRandom } from "@/lib/sound/rng";
import type { LayerHandle } from "@/lib/sound/dsp/layers";
import type { MotionFrame, StrategyBuses } from "@/lib/sound/realism/types";

// Preserve body/air diagnostic IDs; name the chime as an event for the existing role inference.
export const ZEN_LAYER_IDS = ["wind", "drone", "sub", "body-warmth", "chimes-event"] as const;

export function createZenMotion() {
  let load = 0;
  let speed = 0;
  let release = 0;
  let elapsed = 0;
  const phase = audioRandom() * Math.PI * 2;
  return (m: Pick<MotionFrame, "dt" | "speedKmh" | "throttleFast" | "accelMps2" | "regen">) => {
    const dt = clamp(m.dt || 1 / 60, 0.001, 0.1);
    elapsed += dt;
    speed = smoothToward(speed, clamp(m.speedKmh / 150), dt, 2.8);
    const demand = clamp(0.52 * m.throttleFast + 0.48 * clamp(m.accelMps2 / 3));
    load = smoothToward(load, demand, dt, demand > load ? 1.15 : 3.2);
    release = smoothToward(release, clamp(Math.max(m.regen, -m.accelMps2 / 3)), dt, 2.4);
    // Incommensurate phases (approx. 11s, 17s, 43s, 67s). Not a metronomic LFO.
    const breath =
      Math.sin(elapsed * 0.58 + phase) * 0.47 +
      Math.sin(elapsed * 0.36 + phase * 1.7) * 0.32 +
      Math.sin(elapsed * 0.145 + phase * 0.71) * 0.21;
    const tide = Math.sin(elapsed * 0.094 + phase * 1.3) * Math.sin(elapsed * 0.22 + phase);
    return { speed, load, release, breath, tide };
  };
}

type ZenMotion = ReturnType<ReturnType<typeof createZenMotion>>;

/** A bounded, quiet-only event clock. No chimes on strong demand or braking. */
export function createZenChimeClock(random = audioRandom) {
  let next = 11 + 6 * random();
  let last = -Infinity;
  let stableSince: number | null = null;
  let startTime: number | null = null;
  return (
    m: Pick<MotionFrame, "speedKmh" | "accelMps2" | "throttleFast" | "regen">,
    t: number,
    manual = false,
  ) => {
    startTime ??= t;
    const age = Math.max(0, t - startTime);
    const quiet = Math.abs(m.accelMps2) < 0.36 && m.throttleFast < 0.42 && m.regen < 0.15;
    if (!quiet) stableSince = null;
    else stableSince ??= t;
    if (t - last < 42 || !quiet || stableSince === null || t - stableSince < 2.4) return false;
    if (!manual && age < next) return false;
    last = t;
    next = age + 42 + random() * 31;
    return true;
  };
}

function makeLayer(ctx: BaseAudioContext, id: string, destination: AudioNode) {
  const input = ctx.createGain();
  input.gain.value = 0.0001;
  const output = ctx.createGain();
  const pan = ctx.createStereoPanner();
  input.connect(pan).connect(output).connect(destination);
  let muted = false;
  let soloed: boolean | null = null;
  let identityGain = 1;
  let disposed = false;
  let sources: AudioScheduledSourceNode[] = [];
  let nodes: AudioNode[] = [input, pan, output];
  const gate = () => {
    if (!disposed)
      targetParam(
        output.gain,
        muted || soloed === false ? 0.0001 : identityGain,
        ctx.currentTime,
        0.12,
      );
  };
  return {
    input,
    pan,
    addSource<T extends AudioScheduledSourceNode>(node: T): T {
      sources.push(node);
      nodes.push(node);
      return node;
    },
    addNode<T extends AudioNode>(node: T): T {
      nodes.push(node);
      return node;
    },
    handle(update: LayerHandle["update"], trigger?: () => void): LayerHandle {
      return {
        id,
        input,
        output,
        update(m, t) {
          if (!disposed) update(m, t);
        },
        ...(trigger ? { trigger } : {}),
        dispose() {
          if (disposed) return;
          disposed = true;
          for (const source of sources) {
            try {
              source.stop();
            } catch {
              /* already stopped */
            }
          }
          for (const node of nodes) node.disconnect();
          sources = [];
          nodes = [];
        },
        setMuted(value) {
          muted = value;
          gate();
        },
        setSoloed(value) {
          soloed = value;
          gate();
        },
        setIdentityGain(value, t, tau) {
          identityGain = clamp(value, 0.0001, 1.35);
          if (!disposed && !muted && soloed !== false)
            targetParam(output.gain, identityGain, t, tau);
        },
      };
    },
  };
}

type ZenLayer = ReturnType<typeof makeLayer>;

function texture(
  ctx: BaseAudioContext,
  layer: ZenLayer,
  color: NoiseColor,
  seconds: number,
  rate: number,
  frequency: number,
  q: number,
  level: number,
) {
  const src = layer.addSource(createLoopingNoise(ctx, color, rate, seconds));
  const filter = layer.addNode(ctx.createBiquadFilter());
  filter.type = "bandpass";
  filter.frequency.value = frequency;
  filter.Q.value = q;
  const gain = layer.addNode(ctx.createGain());
  gain.gain.value = level;
  src.connect(filter).connect(gain).connect(layer.input);
  // The long beds have different lengths and offsets; they never share a seam.
  src.start(ctx.currentTime, audioRandom() * (seconds - 1));
  return { filter, gain };
}

export function createZenDriveLayers(ctx: BaseAudioContext, buses: StrategyBuses): LayerHandle[] {
  const compute = createZenMotion();
  let last = -1;
  let motion: ZenMotion = { speed: 0, load: 0, release: 0, breath: 0, tide: 0 };
  function controls(m: MotionFrame, t: number) {
    if (t !== last) {
      last = t;
      motion = compute(m);
    }
    return motion;
  }

  const wind = makeLayer(ctx, "wind", buses.beds);
  const lowAir = texture(ctx, wind, "pink", 17, 0.91, 410, 0.61, 0.9);
  const upperAir = texture(ctx, wind, "pink", 23, 1.037, 1100, 0.7, 0.48);
  const windHandle = wind.handle((m, t) => {
    const { speed, load, release, tide, breath } = controls(m, t);
    const pace = Math.sqrt(speed);
    targetParam(
      wind.input.gain,
      0.55 *
        (0.5 + 0.48 * pace + 0.15 * load) *
        (1 + tide * 0.12 + breath * 0.1) *
        (1 - release * 0.2),
      t,
      1.25,
    );
    targetParam(lowAir.filter.frequency, 360 + 260 * pace + 56 * breath, t, 1.7);
    targetParam(upperAir.filter.frequency, 820 + 300 * pace + 80 * load, t, 1.8);
    targetParam(upperAir.gain.gain, 0.29 + 0.19 * pace + 0.04 * breath, t, 1.3);
    // Restrained natural wander; the pan parameter intentionally permits negatives.
    wind.pan.pan.setTargetAtTime(0.13 * tide * m.stereoWidth, t, 2.1);
  });

  // Deliberately broadband (Q < 1.2), replacing the previous fixed sine drone.
  const drone = makeLayer(ctx, "drone", buses.body);
  const breathLow = texture(ctx, drone, "brown", 29, 1.021, 145, 0.95, 1);
  const breathHigh = texture(ctx, drone, "pink", 23, 0.83, 295, 1.05, 0.49);
  const droneHandle = drone.handle((m, t) => {
    const { speed, load, release, tide, breath } = controls(m, t);
    targetParam(
      drone.input.gain,
      0.4 *
        (0.68 + 0.17 * speed + 0.27 * load) *
        (0.91 + 0.2 * breath + 0.09 * tide) *
        (1 - release * 0.29),
      t,
      1.3,
    );
    targetParam(breathLow.filter.frequency, 141 - 18 * load + 16 * breath, t, 1.5);
    targetParam(breathHigh.filter.frequency, 278 + 45 * load + 30 * breath, t, 1.4);
    targetParam(breathHigh.gain.gain, 0.44 + 0.1 * breath, t, 1.55);
  });

  // Soft cabin weight: no low oscillator, no booming 52 Hz note, no sub push at speed.
  const sub = makeLayer(ctx, "sub", buses.body);
  texture(ctx, sub, "brown", 29, 0.86, 104, 0.65, 1);
  const subHandle = sub.handle((m, t) => {
    const { load, release, breath } = controls(m, t);
    targetParam(
      sub.input.gain,
      0.3 * (0.17 + 0.1 * load) * (1 + 0.12 * breath) * (1 - release * 0.24),
      t,
      1.6,
    );
  });

  const warmth = makeLayer(ctx, "body-warmth", buses.body);
  const warmthBed = texture(ctx, warmth, "pink", 17, 1.113, 220, 0.6, 1);
  const warmthHandle = warmth.handle((m, t) => {
    const { speed, load, breath, tide } = controls(m, t);
    targetParam(
      warmth.input.gain,
      0.55 * (0.32 + 0.13 * speed + 0.1 * load) * (1 + 0.22 * tide - 0.11 * breath),
      t,
      2.1,
    );
    targetParam(warmthBed.filter.frequency, 192 + 36 * speed + 22 * tide, t, 2.4);
    warmth.pan.pan.setTargetAtTime(-0.09 * tide * m.stereoWidth, t, 2.5);
  });

  // A soft, single ceramic/metal resonance rather than a whistle, pitch sequence,
  // timer beep, or recognizable melody. Four fixed sine partials; no event-time nodes.
  const chimes = makeLayer(ctx, "chimes-event", buses.accents);
  chimes.input.gain.value = 1;
  const partials = [
    { ratio: 1, amplitude: 0.043, decay: 2.9 },
    { ratio: 1.48, amplitude: 0.015, decay: 2.2 },
    { ratio: 2.07, amplitude: 0.009, decay: 1.45 },
    { ratio: 2.63, amplitude: 0.003, decay: 1.05 },
  ].map((spec) => {
    const osc = chimes.addSource(ctx.createOscillator());
    osc.type = "sine";
    const gain = chimes.addNode(ctx.createGain());
    gain.gain.value = 0;
    osc.connect(gain).connect(chimes.input);
    osc.start();
    return { ...spec, osc, gain };
  });
  const clock = createZenChimeClock();
  let manual = false;
  const chimeHandle = chimes.handle(
    (m, t) => {
      const trigger = clock(m, t, manual);
      manual = false;
      if (!trigger) return;
      const start = t + 0.025;
      const root = 540 + audioRandom() * 115;
      const intensity = 0.77 + audioRandom() * 0.23;
      for (const { osc, gain, ratio, amplitude, decay } of partials) {
        // Frequency changes happen only while absolutely silent; each event is a
        // single resonance (no sequence), with a rounded 250ms onset.
        osc.frequency.setValueAtTime(root * ratio, start);
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(amplitude * intensity, start + 0.25);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + decay + 0.25);
        gain.gain.linearRampToValueAtTime(0, start + decay + 0.35);
      }
    },
    () => {
      manual = true;
    },
  );
  return [windHandle, droneHandle, subHandle, warmthHandle, chimeHandle];
}
