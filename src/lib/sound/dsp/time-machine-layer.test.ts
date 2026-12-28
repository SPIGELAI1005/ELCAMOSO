import { describe, expect, it } from "vitest";
import {
  createTimeMachineJumpGate,
  timeMachineDrift,
  timeMachineLoad,
  timeMachineTickRate,
} from "./time-machine-layer";

const motion = (speedKmh: number, accelMps2: number, syntheticLoad = 0.65, throttle = 0.7) => ({
  speedKmh,
  accelMps2,
  syntheticLoad,
  throttle,
});

function runGate(
  gate: ReturnType<typeof createTimeMachineJumpGate>,
  start: number,
  seconds: number,
  speed: (dt: number) => number,
  accel: number,
  step = 1 / 60,
) {
  const events: number[] = [];
  for (let elapsed = 0; elapsed < seconds; elapsed += step) {
    const m = motion(speed(elapsed), accel);
    if (gate(m, start + elapsed, timeMachineLoad(m)) > 0) events.push(start + elapsed);
  }
  return events;
}

describe("Time Machine temporal motion voice", () => {
  it("reacts to signed acceleration, never confusing braking with positive drive load", () => {
    expect(timeMachineLoad(motion(0, 0))).toBe(0);
    expect(timeMachineLoad(motion(30, 2.1))).toBeGreaterThan(timeMachineLoad(motion(30, 0)));
    expect(timeMachineLoad(motion(30, -2.1))).toBeLessThan(timeMachineLoad(motion(30, 0)) * 0.3);
  });
  it("keeps audible clockwork sparse at cruise but responds beyond low speed and tightens with load", () => {
    expect(timeMachineTickRate(0, 1)).toBe(0);
    expect(timeMachineTickRate(30, 0.12)).toBeGreaterThan(timeMachineTickRate(10, 0.12));
    expect(timeMachineTickRate(70, 0.12)).toBeGreaterThan(timeMachineTickRate(30, 0.12));
    expect(timeMachineTickRate(120, 0.12)).toBeGreaterThan(timeMachineTickRate(70, 0.12));
    expect(timeMachineTickRate(30, 0.8)).toBeGreaterThan(timeMachineTickRate(30, 0.12));
    expect(timeMachineTickRate(160, 1)).toBeLessThan(5);
  });
  it("drifts continuously without a short repetitive envelope", () => {
    const phase = 1.7;
    const values = Array.from({ length: 90 }, (_, i) => timeMachineDrift(i, phase));
    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(1.0);
    expect(values.every((v) => Math.abs(v) <= 1)).toBe(true);
    for (const lag of [3, 5, 13, 24]) {
      const diff =
        values.slice(lag).reduce((sum, value, i) => sum + Math.abs(value - values[i]!), 0) /
        (values.length - lag);
      expect(diff).toBeGreaterThan(0.2);
    }
  });
  it("detects a single genuine pull-away at 60 and 20 Hz and does not repeat under sustained demand", () => {
    for (const step of [1 / 60, 1 / 20]) {
      const gate = createTimeMachineJumpGate();
      expect(runGate(gate, 0, 1, () => 0, 0, step)).toEqual([]);
      const events = runGate(gate, 1, 5, (t) => 2 * t * 3.6, 2, step);
      expect(events).toHaveLength(1);
      expect(events[0]).toBeGreaterThanOrEqual(1.17);
      expect(events[0]).toBeLessThan(1.5);
      expect(runGate(gate, 6, 7, () => 35, 2, step)).toEqual([]);
    }
  });
  it("ignores short impulses, stationary sensor spikes, braking, and a resumed cruise", () => {
    const gate = createTimeMachineJumpGate();
    runGate(gate, 0, 1, () => 0, 0);
    expect(runGate(gate, 1, 0.13, (t) => t * 10, 2.5)).toEqual([]);
    expect(runGate(gate, 1.13, 1, () => 0, 2.5)).toEqual([]);
    expect(runGate(gate, 2.13, 1, (t) => 15 - t * 15, -3)).toEqual([]);
    expect(runGate(gate, 3.13, 2, () => 10, 0)).toEqual([]);
    const resumed = createTimeMachineJumpGate();
    expect(runGate(resumed, 0, 3, (t) => 20 + t * 7.2, 2)).toEqual([]);
  });
  it("requires quiet low speed and cooldown before another effect", () => {
    const gate = createTimeMachineJumpGate();
    runGate(gate, 0, 1, () => 0, 0);
    expect(runGate(gate, 1, 3, (t) => t * 7.2, 2)).toHaveLength(1);
    runGate(gate, 4, 2, (t) => Math.max(0, 21.6 - t * 13.5), -3);
    runGate(gate, 6, 1, () => 0, 0);
    expect(runGate(gate, 7, 3, (t) => t * 7.2, 2)).toEqual([]);
    runGate(gate, 10, 2, (t) => Math.max(0, 21.6 - t * 13.5), -3);
    runGate(gate, 12, 3, () => 0, 0);
    expect(runGate(gate, 15, 3, (t) => t * 7.2, 2)).toHaveLength(1);
  });
});
