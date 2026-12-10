import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  isReindeerCallProfile,
  REINDEER_CALL_CLIPS,
  REINDEER_CALLS_URL,
  REINDEER_KIND_ODDS,
  REINDEER_TIMING,
  ReindeerCallScheduler,
} from "@/lib/sound/reindeer-calls";

const root = join(__dirname, "../../..");

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("reindeer calls", () => {
  it("belong to Santa Christmas Sleigh only", () => {
    expect(isReindeerCallProfile("santa-christmas-sleigh")).toBe(true);
    expect(isReindeerCallProfile("santa-sleigh")).toBe(false);
    expect(isReindeerCallProfile("romanian-85-carriage")).toBe(false);
  });

  it("ship as one small precached file with sane clip windows", () => {
    const file = join(root, "public", REINDEER_CALLS_URL);
    expect(existsSync(file)).toBe(true);
    expect(statSync(file).size).toBeLessThan(150_000);
    expect(readFileSync(join(root, "public/sw.js"), "utf8")).toContain(`"${REINDEER_CALLS_URL}"`);
    expect(Object.values(REINDEER_KIND_ODDS).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
    let prevEnd = 0;
    for (const c of REINDEER_CALL_CLIPS) {
      expect(c.start - prevEnd).toBeGreaterThanOrEqual(0.25);
      expect(c.end).toBeGreaterThan(c.start);
      expect(c.end - c.start).toBeLessThan(2.5);
      prevEnd = c.end;
    }
  });

  it("are sparse, random, never overlapping and never the same clip twice in a row", () => {
    const rand = seeded(7);
    const s = new ReindeerCallScheduler(rand);
    const starts: number[] = [];
    const clips: number[] = [];
    for (let t = 0; t < 3600; t += 1 / 60) {
      const ev = s.step(t);
      if (ev) {
        starts.push(t);
        clips.push(ev.clip);
        expect(ev.rate).toBeGreaterThanOrEqual(0.96);
        expect(ev.rate).toBeLessThanOrEqual(1.04);
      }
    }
    expect(starts[0]).toBeGreaterThanOrEqual(REINDEER_TIMING.firstMin);
    expect(starts[0]).toBeLessThanOrEqual(REINDEER_TIMING.firstMax + 0.1);
    const gaps = starts.slice(1).map((t, i) => t - starts[i]!);
    for (const g of gaps) expect(g).toBeGreaterThanOrEqual(REINDEER_TIMING.gapMin - 0.1);
    // about one call per 30-75 s: an hour holds roughly 50-120
    expect(starts.length).toBeGreaterThan(40);
    expect(starts.length).toBeLessThan(130);
    // not a fixed timer
    expect(new Set(gaps.map((g) => Math.round(g))).size).toBeGreaterThan(10);
    for (let i = 1; i < clips.length; i++) expect(clips[i]).not.toBe(clips[i - 1]);
    // grunts dominate, the bugle is rare
    const bugles = clips.filter((c) => REINDEER_CALL_CLIPS[c]!.kind === "bugle").length;
    const grunts = clips.filter((c) => REINDEER_CALL_CLIPS[c]!.kind === "grunt").length;
    expect(grunts).toBeGreaterThan(bugles * 3);
  });

  it("keeps clear of a snort that just played", () => {
    const s = new ReindeerCallScheduler(seeded(3));
    let fired = -1;
    for (let t = 0; t < 120 && fired < 0; t += 0.05) {
      // a snort is always "just now": the call must wait
      const ev = s.step(t, t - 1);
      if (ev) fired = t;
    }
    expect(fired).toBe(-1);
    const free = new ReindeerCallScheduler(seeded(3));
    let ok = false;
    for (let t = 0; t < 120 && !ok; t += 0.05) ok = free.step(t, -1e9) !== null;
    expect(ok).toBe(true);
  });
});
