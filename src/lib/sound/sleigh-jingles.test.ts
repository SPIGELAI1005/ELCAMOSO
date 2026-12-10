import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  JingleScheduler,
  SLEIGH_JINGLE_CLIPS,
  SLEIGH_JINGLE_CREDITS,
  SLEIGH_JINGLE_FIRST_DELAY_S,
  SLEIGH_JINGLE_GAIN_RANGE_DB,
  SLEIGH_JINGLE_INTERVAL_S,
  SLEIGH_JINGLE_PITCH_RANGE,
  SLEIGH_JINGLES_URL,
} from "@/lib/sound/sleigh-jingles";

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

describe("sleigh jingles", () => {
  it("ship as one small precached file with silence between the clips", () => {
    const file = join(root, "public", SLEIGH_JINGLES_URL);
    expect(existsSync(file)).toBe(true);
    expect(statSync(file).size).toBeLessThan(160_000);
    expect(readFileSync(join(root, "public/sw.js"), "utf8")).toContain(`"${SLEIGH_JINGLES_URL}"`);
    let prevEnd = 0;
    for (const c of SLEIGH_JINGLE_CLIPS) {
      expect(c.start - prevEnd).toBeGreaterThanOrEqual(0.25);
      expect(c.end - c.start).toBeLessThan(2.5);
      prevEnd = c.end;
    }
  });

  it("ring at random every 6-15 s with varied clips, pitch and volume", () => {
    const s = new JingleScheduler(seeded(11));
    const starts: number[] = [];
    const clips: number[] = [];
    const rates: number[] = [];
    const gains: number[] = [];
    for (let t = 0; t < 1800; t += 1 / 60) {
      const ev = s.step(t);
      if (!ev) continue;
      starts.push(t);
      clips.push(ev.clip);
      rates.push(ev.rate);
      gains.push(20 * Math.log10(ev.gain));
    }
    expect(starts[0]).toBeGreaterThanOrEqual(SLEIGH_JINGLE_FIRST_DELAY_S[0]);
    expect(starts[0]).toBeLessThanOrEqual(SLEIGH_JINGLE_FIRST_DELAY_S[1] + 0.1);
    const gaps = starts.slice(1).map((t, i) => t - starts[i]!);
    for (const g of gaps) {
      expect(g).toBeGreaterThanOrEqual(SLEIGH_JINGLE_INTERVAL_S[0] - 0.05);
      expect(g).toBeLessThanOrEqual(SLEIGH_JINGLE_INTERVAL_S[1] + 0.05);
    }
    expect(new Set(gaps.map((g) => Math.round(g))).size).toBeGreaterThan(5);
    for (let i = 1; i < clips.length; i++) expect(clips[i]).not.toBe(clips[i - 1]);
    expect(new Set(clips).size).toBe(SLEIGH_JINGLE_CLIPS.length);
    for (const r of rates)
      expect(Math.abs(r - 1)).toBeLessThanOrEqual(SLEIGH_JINGLE_PITCH_RANGE + 1e-9);
    for (const g of gains)
      expect(Math.abs(g)).toBeLessThanOrEqual(SLEIGH_JINGLE_GAIN_RANGE_DB + 1e-6);
  });

  it("credit every source with author, licence and URL", () => {
    for (const c of SLEIGH_JINGLE_CREDITS) {
      expect(c.author.length).toBeGreaterThan(0);
      expect(c.licence).toMatch(/CC0|Public domain/);
      expect(c.sourceUrl).toMatch(/^https:\/\/(freesound\.org|commons\.wikimedia\.org)\//);
    }
    expect(SLEIGH_JINGLE_CREDITS).toHaveLength(3);
  });
});
