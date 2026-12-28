import "@/test-utils/install-web-audio";
import { describe, expect, it } from "vitest";
import {
  createZenChimeClock,
  createZenDriveLayers,
  createZenMotion,
  ZEN_LAYER_IDS,
} from "@/lib/sound/dsp/zen-drive-layer";
import { seedAudioRandom } from "@/lib/sound/rng";
import type { MotionFrame } from "@/lib/sound/realism/types";

const quiet = {
  speedKmh: 80,
  accelMps2: 0,
  throttleFast: 0.22,
  regen: 0,
  dt: 1 / 60,
  stereoWidth: 0.75,
};
const push = { ...quiet, accelMps2: 2, throttleFast: 0.8 };
const release = { ...quiet, accelMps2: -1.5, throttleFast: 0, regen: 0.6 };

describe("Zen Drive sound identity", () => {
  it("lets breath and tide evolve without pitch tied to speed, and smooths effort / release", () => {
    seedAudioRandom(1005);
    const motion = createZenMotion();
    const calm = motion(quiet);
    expect(calm.speed).toBeLessThan(0.02);
    const breaths: number[] = [];
    for (let i = 0; i < 60 * 70; i++) breaths.push(motion(quiet).breath);
    expect(Math.max(...breaths) - Math.min(...breaths)).toBeGreaterThan(1.2);
    const before = motion(quiet);
    const immediate = motion(push);
    expect(immediate.load - before.load).toBeLessThan(0.03);
    for (let i = 0; i < 60 * 5; i++) motion(push);
    const demand = motion(push);
    expect(demand.load).toBeGreaterThan(before.load + 0.4);
    expect(demand.speed).toBeCloseTo(before.speed, 3);
    for (let i = 0; i < 60 * 5; i++) motion(release);
    const after = motion(release);
    expect(after.release).toBeGreaterThan(0.45);
    expect(after.load).toBeLessThan(demand.load * 0.35);
  });

  it("waits through acceleration and regen, never adding a speed-linked chime", () => {
    const clock = createZenChimeClock(() => 0.5);
    const events: number[] = [];
    for (let i = 0; i <= 1300; i++) {
      const t = i / 10 + 20;
      const state =
        t < 38 ? push : t >= 90 && t < 100 ? release : { ...quiet, speedKmh: t > 70 ? 130 : 20 };
      if (clock(state, t)) events.push(t);
    }
    expect(events.length).toBeGreaterThanOrEqual(2);
    expect(events.length).toBeLessThanOrEqual(3);
    expect(events[0]).toBeGreaterThanOrEqual(40.4);
    expect(events.every((t) => t < 90 || t >= 102.4)).toBe(true);
    expect(events.slice(1).every((t, i) => t - events[i]! >= 42)).toBe(true);
  });

  it("uses the same cooldown and quiet threshold even for a manual lab trigger", () => {
    const clock = createZenChimeClock(() => 0);
    expect(clock(quiet, 0, true)).toBe(false);
    expect(clock(quiet, 3, true)).toBe(true);
    expect(clock(quiet, 16, true)).toBe(false);
    expect(clock(push, 47, true)).toBe(false);
    expect(clock(quiet, 48, true)).toBe(false);
    expect(clock(quiet, 51, true)).toBe(true);
  });

  it("renders bounded independent chime layers, with silence before the first gentle event", async () => {
    const sr = 24_000;
    const ctx = new OfflineAudioContext(2, sr * 25, sr);
    const bed = ctx.createGain();
    const body = ctx.createGain();
    seedAudioRandom(1005);
    const layers = createZenDriveLayers(ctx, {
      beds: bed,
      body,
      accents: ctx.destination,
      profile: ctx.destination,
    });
    expect(layers.map((x) => x.id)).toEqual([...ZEN_LAYER_IDS]);
    for (let i = 0; i < 25 * 60; i++)
      for (const layer of layers) layer.update(quiet as MotionFrame, i / 60);
    const audio = await ctx.startRendering();
    const pcm = audio.getChannelData(0);
    const peak = (a: number, b: number) =>
      pcm.slice(a * sr, b * sr).reduce((p, x) => Math.max(p, Math.abs(x)), 0);
    expect(peak(0, 10)).toBeLessThan(1e-6);
    expect(peak(11, 21)).toBeGreaterThan(0.01);
    expect(peak(11, 21)).toBeLessThan(0.09);
    expect(peak(22, 25)).toBeLessThan(1e-6);
    expect(pcm.every(Number.isFinite)).toBe(true);
    layers.forEach((layer) => layer.dispose());
  }, 30_000);
});
