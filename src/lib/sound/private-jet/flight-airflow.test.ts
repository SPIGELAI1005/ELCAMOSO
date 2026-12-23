import { describe, expect, it } from "vitest";
import type { DriveState } from "@/lib/drive/model";
import {
  createFlightAirflowModel,
  PRIVATE_JET_FLIGHT_AIRFLOW,
  TURBINE_JET_FLIGHT_AIRFLOW,
} from "./flight-airflow";

const frame = (kmh: number, throttle = 0.24, acceleration = 0, regen = 0): DriveState => ({
  speed: kmh / 3.6,
  speedNormalized: kmh / 160,
  acceleration,
  accelerationNormalized: Math.abs(acceleration) / 4.5,
  throttle,
  load: throttle,
  regen,
  rpm: 0,
  gear: 0,
  timestamp: 0,
  jerk: 0,
  isShifting: false,
});
const HZ = 60;
function run(
  model: ReturnType<typeof createFlightAirflowModel>,
  input: DriveState,
  seconds: number,
) {
  let last = model.step(input, 0);
  for (let i = 0; i < seconds * HZ; i++) last = model.step(input, 1 / HZ);
  return last;
}

for (const style of [PRIVATE_JET_FLIGHT_AIRFLOW, TURBINE_JET_FLIGHT_AIRFLOW]) {
  describe(`flight airflow ${style.seed}`, () => {
    it("is silent at idle and under GPS jitter, even with parked throttle", () => {
      const m = createFlightAirflowModel(style);
      expect(run(m, frame(0, 0), 3).gain).toBe(0);
      expect(run(m, frame(1.7, 0.9, 2.5), 4).gain).toBe(0);
    });

    it("builds progressively through normal road speeds before cruise", () => {
      const gains = [5, 20, 35, 50, 75, 100].map(
        (kmh) => run(createFlightAirflowModel(style), frame(kmh, 0.3, 0.4), 12).gain,
      );
      for (let i = 1; i < gains.length; i++) expect(gains[i]!).toBeGreaterThan(gains[i - 1]!);
      const coasting = run(createFlightAirflowModel(style), frame(50, 0.24), 12);
      const pulling = run(createFlightAirflowModel(style), frame(50, 0.9, 2.5), 12);
      expect(pulling.spool).toBeGreaterThan(coasting.spool);
      expect(pulling.gain).toBeGreaterThan(coasting.gain * 1.8);
      expect(pulling.lowpassHz).toBeGreaterThan(coasting.lowpassHz);
    });

    it("relaxes instead of pumping and releases the previous thrust gradually", () => {
      const m = createFlightAirflowModel(style);
      const pull = run(m, frame(60, 0.9, 2.5), 10);
      const lift = run(m, frame(60, 0, -1.2, 0.5), 0.5);
      const tail = run(m, frame(60, 0, -1.2, 0.5), 5);
      expect(lift.gain).toBeLessThan(pull.gain);
      expect(lift.gain).toBeGreaterThan(tail.gain);
      expect(tail.spool).toBeLessThan(lift.spool);
      const stop = run(m, frame(0, 0), 0.5);
      expect(stop.gain).toBeGreaterThan(0);
      expect(run(m, frame(0, 0), 12).gain).toBe(0);
    });

    it("remains bounded, nonzero and gently varied after one minute cruising", () => {
      const m = createFlightAirflowModel(style);
      run(m, frame(60, 0.24), 12);
      const values = Array.from({ length: 60 * HZ }, () => m.step(frame(60), 1 / HZ).gain);
      const min = Math.min(...values);
      const max = Math.max(...values);
      expect(min).toBeGreaterThan(0.01);
      expect(max / min).toBeLessThan(1.14);
      expect(max / min).toBeGreaterThan(1.02);
      const bad = m.step(frame(NaN, NaN, NaN, NaN), NaN);
      expect(Number.isFinite(bad.gain)).toBe(true);
      expect(Number.isFinite(bad.lowpassHz)).toBe(true);
    });
  });
}
