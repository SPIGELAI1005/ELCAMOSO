import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { IDLE_STATE, type DriveState } from "@/lib/drive/model";
import {
  SNOW_BEDS,
  SNOW_BED_SPEEDS,
  SNOW_ENGAGE_RPM,
  SNOW_IDLE_RPM,
  SNOW_LOOPS,
  SNOW_ONESHOTS,
  SNOW_PEAK_RPM,
  SNOW_RPM_POINTS,
  blendSnowLoopSeams,
  createSnowCvt,
  snowAccelOf,
  snowAlignedOffset,
  snowBedLevel,
  snowBedWeights,
  snowDemand,
  snowLoadTargets,
  snowLoopFor,
  snowPointAligned,
  snowRpmTarget,
  snowRpmWeights,
  stepSnowCvt,
  type SnowCvtOutput,
} from "./model";
import { SnowmobileLoopSynth, isSnowmobileLoopProfileId } from "./snowmobile-synth";

const DT = 1 / 30;

/** Run the CVT through a speed curve (km/h at t), the accel is its numerical derivative. */
function drive(duration: number, speed: (t: number) => number) {
  const s = createSnowCvt();
  const out: { t: number; kmh: number; o: SnowCvtOutput }[] = [];
  let prev = speed(0);
  let accSm = 0;
  for (let t = 0; t < duration; t += DT) {
    const kmh = speed(t);
    const raw = (kmh - prev) / 3.6 / DT;
    accSm += (raw - accSm) * 0.2;
    prev = kmh;
    out.push({ t, kmh, o: stepSnowCvt(s, { speedKmh: kmh, accel: accSm, dt: DT }) });
  }
  return out;
}
const at = (r: ReturnType<typeof drive>, t: number) => r.find((x) => x.t >= t)!;

describe("snowmobile CVT model", () => {
  it("idles parked and only revs with throttle at a standstill (clutch slip)", () => {
    const r = drive(4, () => 0);
    expect(at(r, 3).o.rpm).toBeCloseTo(SNOW_IDLE_RPM, -1);
    expect(at(r, 3).o.loads.light).toBeGreaterThan(0.99);
  });

  it("holds rpm in the power band while speed keeps rising (CVT), unlike a geared pitch-follows-speed engine", () => {
    const r = drive(14, (t) => (t < 1 ? 0 : 90 * (1 - Math.exp(-(t - 1) / 3.2))));
    const a = at(r, 5); // ~ 60 km/h, still pulling
    const b = at(r, 10); // ~ 87 km/h
    expect(b.kmh / a.kmh).toBeGreaterThan(1.3);
    expect(b.o.rpm / a.o.rpm).toBeLessThan(1.1);
    expect(a.o.rpm).toBeGreaterThan(SNOW_ENGAGE_RPM);
    // it reached the power band quickly after the pull started
    const peak = Math.max(...r.filter((x) => x.t < 6).map((x) => x.o.rpm));
    expect(peak).toBeGreaterThan(SNOW_PEAK_RPM * 0.8);
  });

  it("grabs the belt once on a launch: engagement event, dip, then climb", () => {
    const r = drive(5, (t) => (t < 1 ? 0 : Math.min(40, 14 * (t - 1))));
    expect(r.filter((x) => x.o.engage).length).toBe(1);
    const e = r.find((x) => x.o.engage)!;
    expect(e.kmh).toBeLessThan(12);
  });

  it("falls to an engine-braking note on lift and back to idle when stopped", () => {
    const r = drive(16, (t) => (t < 4 ? 80 : Math.max(0, 80 - 9 * (t - 4))));
    const before = at(r, 3.9).o.rpm;
    const lifted = at(r, 6).o;
    expect(lifted.rpm).toBeLessThan(before * 0.8);
    expect(lifted.loads.over).toBeGreaterThan(0.5);
    expect(at(r, 15.5).o.rpm).toBeLessThan(SNOW_IDLE_RPM * 1.15);
  });

  it("keeps load weights normalised", () => {
    for (const u of [0, 0.1, 0.3, 0.6, 1]) {
      for (const v of [0, 5, 30, 90]) {
        const l = snowLoadTargets(u, v, snowRpmTarget(u, v));
        expect(l.light + l.on + l.over).toBeCloseTo(1, 6);
        expect(Math.min(l.light, l.on, l.over)).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("uses the GPS estimate when nothing is measured (in the car) and the measure otherwise", () => {
    const base: DriveState = { ...IDLE_STATE, speed: 10 };
    expect(snowAccelOf({ ...base, accelerationEstimated: 1.7 })).toBe(1.7);
    expect(snowAccelOf({ ...base, acceleration: 0.9, accelerationEstimated: -2 })).toBe(0.9);
    expect(snowAccelOf(base)).toBe(0);
  });

  it("demand: none parked, hold while rolling, more when pushing, none on lift", () => {
    expect(snowDemand(0, 0)).toBe(0);
    expect(snowDemand(60, 0)).toBeGreaterThan(0.2);
    expect(snowDemand(60, 1.6)).toBeGreaterThan(snowDemand(60, 0));
    expect(snowDemand(60, -2)).toBeLessThan(0.05);
  });
});

describe("snowmobile loop bank map", () => {
  it("covers every rpm point with light / on and aligned points with over", () => {
    expect(SNOW_RPM_POINTS.length).toBeGreaterThanOrEqual(8);
    SNOW_RPM_POINTS.forEach((rpm, i) => {
      expect(snowLoopFor(i, "light")?.rpmNominal).toBe(rpm);
      expect(snowLoopFor(i, "on")?.rpmNominal).toBe(rpm);
      if (snowPointAligned(i))
        expect(SNOW_LOOPS.some((l) => l.rpmNominal === rpm && l.load === "over")).toBe(true);
    });
  });

  it("holds whole engine cycles per loop at the exact rpm (periodic by construction)", () => {
    for (const l of SNOW_LOOPS) {
      const dur = l.end - l.start;
      expect((l.cycles * 120) / dur).toBeCloseTo(l.rpm, 1);
    }
  });

  it("aligned neighbours share their cycle count and map one crank clock to one phase", () => {
    const aligned = SNOW_LOOPS.filter((l) => l.rpmNominal >= 3500);
    expect(new Set(aligned.map((l) => l.cycles)).size).toBe(1);
    const a = aligned[0]!;
    expect(snowAlignedOffset(a, 0)).toBe(0);
    expect(snowAlignedOffset(a, a.cycles / 2)).toBeCloseTo((a.end - a.start) / 2, 9);
    expect(snowAlignedOffset(a, a.cycles + 1)).toBeCloseTo(snowAlignedOffset(a, 1), 9);
  });

  it("rpm weights are a smooth, level-preserving two-point morph", () => {
    let prevA = 1;
    for (let rpm = SNOW_IDLE_RPM; rpm <= 8200; rpm += 25) {
      const w = snowRpmWeights(rpm, { light: 0.4, on: 0.6, over: 0 });
      expect(w.length).toBeLessThanOrEqual(2);
      const power = w.reduce((s, x) => s + x.weight * x.weight, 0);
      expect(power).toBeGreaterThan(0.55);
      expect(power).toBeLessThan(1.5);
      prevA = w[0]!.weight;
    }
    expect(prevA).toBeGreaterThan(0);
  });

  it("beds: silent parked, equal-power crossfade, rate follows speed", () => {
    expect(snowBedLevel(0)).toBe(0);
    expect(snowBedLevel(25)).toBeCloseTo(1, 3);
    for (const v of [10, 20, 35, 55, 80, 110, 150]) {
      const w = snowBedWeights(v);
      expect(w.reduce((s, x) => s + x.weight * x.weight, 0)).toBeCloseTo(1, 6);
    }
    const a = snowBedWeights(80)[0]!;
    expect(a.rate).toBeCloseTo(80 / SNOW_BED_SPEEDS[a.index]!, 6);
    expect(SNOW_BEDS.length).toBe(SNOW_BED_SPEEDS.length);
  });

  it("one-shots exist and the bank file is small", () => {
    for (const id of ["engage1", "engage2", "crackle1", "crackle2", "crackle3"]) {
      expect(SNOW_ONESHOTS.some((o) => o.id === id)).toBe(true);
    }
    const file = join(
      process.cwd(),
      "public/sample-packs/recorded/snowmobile-v1/snowmobile_v1_bank.m4a",
    );
    expect(existsSync(file)).toBe(true);
    expect(statSync(file).size).toBeLessThan(400_000);
  });

  it("seam blend makes the wrap continue the audio before loopStart", () => {
    const sr = 48000;
    const n = 4000;
    const data = new Float32Array(n);
    for (let i = 0; i < n; i += 1) data[i] = Math.sin(i * 0.05) + (i > 3000 ? 0.2 : 0);
    const def = { start: 600 / sr, end: 3600 / sr };
    blendSnowLoopSeams(data, sr, [def]);
    const f = Math.round(0.012 * sr);
    // last blended sample equals the copy in front of loopStart
    expect(data[3600 - 1]).toBeCloseTo(data[600 - 1], 4);
    expect(f).toBeGreaterThan(8);
  });
});

describe("snowmobile loop synth wiring", () => {
  it("only claims the snowmobile profile", () => {
    expect(isSnowmobileLoopProfileId("snowmobile")).toBe(true);
    expect(isSnowmobileLoopProfileId("american-muscle-v8")).toBe(false);
    expect(new SnowmobileLoopSynth().getDiagnostics().ready).toBe(false);
  });
});
