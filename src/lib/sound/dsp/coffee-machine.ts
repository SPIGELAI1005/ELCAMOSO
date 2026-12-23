/** Original espresso-machine sound, no external recordings or vehicle engine alias. */
import type { LayerHandle } from "./layers";
import type { MotionFrame } from "@/lib/sound/realism/types";

const clamp = (x: number) => Math.min(1, Math.max(0, Number.isFinite(x) ? x : 0));
const follow = (x: number, target: number, dt: number, tau: number) =>
  x + (target - x) * (1 - Math.exp(-dt / tau));

export function createCoffeeMachineModel() {
  let phase = 0, speed = 0, demand = 0, pressure = 0, steam = 0, cooldown = 0;
  let previousDemand = 0;
  return {
    step(kmh: number, load: number, acceleration: number, regen: number, delta: number) {
      const dt = Math.min(0.25, Math.max(0, Number.isFinite(delta) ? delta : 0));
      phase += dt;
      const moving = clamp((kmh - 2) / 10);
      speed = follow(speed, clamp(kmh / 140), dt, 0.8);
      demand = follow(demand, moving * clamp(load) * (1 - clamp(regen)), dt, 0.35);
      const pull = clamp(acceleration / 2.5);
      const drive = demand * (0.32 + 0.68 * pull);
      pressure = follow(pressure, drive, dt, drive > pressure ? 1.1 : 2.8);
      cooldown = Math.max(0, cooldown - dt);
      if (cooldown === 0 && pressure > 0.12 && previousDemand - demand > 0.005 &&
          (load < 0.18 || regen > 0.35)) {
        steam = Math.min(0.12, 0.04 + pressure * 0.15);
        cooldown = 7;
      }
      previousDemand = demand;
      steam = follow(steam, 0, dt, 0.85);
      // A brew cycle breathes independently of road speed: subtle 9–18s variation,
      // not a pitch warble, rain-like broadband wash or repeating electronic tone.
      const cycle = 0.72 + 0.16 * Math.sin(phase * 2 * Math.PI / 11.7) +
        0.1 * Math.sin(phase * 2 * Math.PI / 17.3 + 0.8);
      return {
        pump: moving * (0.034 + 0.08 * speed + 0.105 * pressure) * cycle,
        grinder: moving * drive * (0.28 + 0.28 * speed),
        brew: moving * (0.055 + 0.115 * speed + 0.06 * pressure) * (1.05 - cycle * 0.3),
        steam,
        pumpHz: 47 + 16 * speed + 8 * pressure,
        grinderHz: 135 + 210 * speed + 85 * demand,
      };
    },
  };
}

function noiseBuffer(ctx: BaseAudioContext, seconds: number, seed: number, bubble = false) {
  const size = Math.ceil(ctx.sampleRate * seconds), fade = Math.round(ctx.sampleRate * 0.055);
  const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let state = 0, envelope = 0;
  for (let i = 0; i < size; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const random = seed / 0x100000000;
    state = state * 0.75 + (random * 2 - 1) * 0.25;
    if (bubble && random > 0.9997) envelope = 0.5 + random * 0.3;
    envelope *= 0.999;
    data[i] = bubble ? state * (0.18 + envelope * 1.7) : state * 0.65 + (random * 2 - 1) * 0.2;
    if (i < fade) data[i] *= i / fade;
    else if (i > size - fade) data[i] *= (size - i) / fade;
  }
  return buffer;
}

export function createCoffeeMachineLayer(ctx: BaseAudioContext, destination: AudioNode): LayerHandle {
  const input = ctx.createGain(), output = ctx.createGain();
  input.connect(output).connect(destination);
  const sources: AudioScheduledSourceNode[] = [];
  const nodes: AudioNode[] = [input, output];
  const gain = () => { const g = ctx.createGain(); g.gain.value = 0; nodes.push(g); return g; };
  const filter = (type: BiquadFilterType, hz: number, q: number) => {
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q;
    nodes.push(f); return f;
  };
  const noise = (seconds: number, seed: number, bubble = false) => {
    const n = ctx.createBufferSource(); n.buffer = noiseBuffer(ctx, seconds, seed, bubble);
    n.loop = true; n.start(); sources.push(n); return n;
  };
  const oscillator = (type: OscillatorType, hz: number) => {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = hz; o.start(); sources.push(o); return o;
  };
  // Vibratory pump: softened motor harmonic and an asymmetric pressure rattle.
  const motor = oscillator("triangle", 47), harmonics = oscillator("sawtooth", 94);
  const pumpFilter = filter("lowpass", 360, 0.6), pumpGain = gain();
  motor.connect(pumpFilter); harmonics.connect(pumpFilter);
  pumpFilter.connect(pumpGain).connect(input);
  // Coffee grinder: coarse churning grains, rather than a high electronic whistle.
  const grinder = noise(6.7, 0x0c0ffee), grinderFilter = filter("bandpass", 330, 0.85), grinderGain = gain();
  grinder.connect(grinderFilter).connect(grinderGain).connect(input);
  // Irregular liquid bubbles / drips plus a softly filtered steam release.
  const brew = noise(11.9, 0xbea05, true), brewFilter = filter("bandpass", 780, 0.8), brewGain = gain();
  brew.connect(brewFilter).connect(brewGain).connect(input);
  const steam = noise(7.3, 0x57ea), steamHP = filter("highpass", 850, 0.6),
    steamLP = filter("lowpass", 2200, 0.5), steamGain = gain();
  steam.connect(steamHP).connect(steamLP).connect(steamGain).connect(input);

  const model = createCoffeeMachineModel();
  let muted = false, soloed: boolean | null = null, identity = 1, disposed = false;
  const gate = () => { output.gain.value = muted || soloed === false ? 0 : identity; };
  return {
    id: "coffee-machine", input, output,
    update(m: MotionFrame, t: number) {
      if (disposed) return;
      const s = model.step(m.speedKmh, m.syntheticLoad, m.accelMps2, m.regen, m.dt);
      pumpGain.gain.setTargetAtTime(s.pump, t, 0.18);
      grinderGain.gain.setTargetAtTime(s.grinder, t, 0.35);
      brewGain.gain.setTargetAtTime(s.brew, t, 0.3);
      steamGain.gain.setTargetAtTime(s.steam, t, 0.16);
      motor.frequency.setTargetAtTime(s.pumpHz, t, 0.3);
      harmonics.frequency.setTargetAtTime(s.pumpHz * 2, t, 0.3);
      grinderFilter.frequency.setTargetAtTime(s.grinderHz, t, 0.3);
    },
    setMuted(v) { muted = v; gate(); }, setSoloed(v) { soloed = v; gate(); },
    setIdentityGain(v) { identity = Math.max(0, Math.min(2, v)); gate(); },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const n of sources) { try { n.stop(); } catch { /* already stopped */ } n.disconnect(); }
      for (const n of nodes) n.disconnect();
    },
  };
}
