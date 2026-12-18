import { describe, expect, it } from "vitest";
import { IDLE_STATE } from "@/lib/drive/model";
import { coyoteCruiseTexture, hasSteadyCoyoteCruise } from "./cruise";

describe("V8 steady-cruise texture", () => {
  const steady = { ...IDLE_STATE, speed: 50 / 3.6, rpm: 1800, gear: 3, throttle: 0.18 };

  it("is allowed only at steady speed, not while pulling, braking, shifting or parked", () => {
    expect(hasSteadyCoyoteCruise(steady, steady.rpm, 3)).toBe(true);
    for (const fields of [
      { speed: 0 },
      { speed: 12 / 3.6 },
      { accelerationEstimated: 1.1 },
      { acceleration: -0.8 },
      { regen: 0.3 },
      { throttle: 0.65 },
      { isShifting: true },
      { gear: 4 },
    ])
      expect(hasSteadyCoyoteCruise({ ...steady, ...fields }, steady.rpm, 3)).toBe(false);
  });

  it("eases in and changes slowly and subtly to avoid a new repeating beat", () => {
    expect(coyoteCruiseTexture(1.7, 1800, 4)).toEqual({ idleGain: 0, loadMix: 0 });
    const half = coyoteCruiseTexture(2.5, 1800, 4);
    const full = coyoteCruiseTexture(4, 1800, 4);
    expect(half.idleGain).toBeGreaterThan(0);
    expect(half.idleGain).toBeLessThan(full.idleGain);
    expect(coyoteCruiseTexture(4, 4000, 4).idleGain).toBeLessThan(full.idleGain);
    const samples = Array.from({ length: 60 }, (_, i) => coyoteCruiseTexture(4, 1800, i));
    expect(new Set(samples.map((s) => Math.round(s.idleGain * 100))).size).toBeGreaterThan(6);
    expect(samples.every((s) => s.idleGain <= 0.201 && s.loadMix > 0 && s.loadMix < 0.1)).toBe(
      true,
    );
  });
});
