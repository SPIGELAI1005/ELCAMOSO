import "@/test-utils/install-web-audio";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  SleighSong,
  SLEIGH_SONG_LOOP_END_S,
  SLEIGH_SONG_LOOP_START_S,
  SLEIGH_SONG_SOURCE_SAMPLES,
  SLEIGH_SONG_TIMING,
  SLEIGH_SONG_URL,
  SongGate,
} from "@/lib/sound/sleigh-song";

const root = join(__dirname, "../../..");

describe("sleigh song overlay", () => {
  it("is one small precached file whose loop window fits the file", () => {
    const file = join(root, "public", SLEIGH_SONG_URL);
    expect(existsSync(file)).toBe(true);
    expect(statSync(file).size).toBeLessThan(400_000);
    expect(readFileSync(join(root, "public/sw.js"), "utf8")).toContain(`"${SLEIGH_SONG_URL}"`);
    expect(SLEIGH_SONG_LOOP_START_S).toBeCloseTo(0.1, 6);
    expect(SLEIGH_SONG_LOOP_END_S * 48000).toBeLessThanOrEqual(
      SLEIGH_SONG_SOURCE_SAMPLES - 0.1 * 48000 + 1,
    );
    expect(SLEIGH_SONG_LOOP_END_S - SLEIGH_SONG_LOOP_START_S).toBeGreaterThan(20);
  });

  it("uses the Caravan-style speed gate: arm 2-4 s above 15 km/h, pause below 12 km/h", () => {
    const g = new SongGate(() => 0.5);
    // below the gate: off
    expect(g.step(0, 5)).toBe(false);
    // a short spike does not start it
    expect(g.step(1, 30)).toBe(false);
    expect(g.step(2, 5)).toBe(false);
    // held above 15 km/h for 2-4 s: starts (here 3 s)
    expect(g.step(10, 30)).toBe(false);
    expect(g.step(12, 30)).toBe(false);
    expect(g.step(13.1, 30)).toBe(true);
    // 12-15 km/h keeps playing (hysteresis), below 12 pauses
    expect(g.step(14, 13)).toBe(true);
    expect(g.step(15, 11)).toBe(false);
    expect(SLEIGH_SONG_TIMING.exitKmh).toBeLessThan(SLEIGH_SONG_TIMING.enterKmh);
  });

  it("stays silent and idle until it has decoded", () => {
    const ctx = new OfflineAudioContext(2, 4800, 48000);
    const song = new SleighSong(ctx as never, ctx.destination as never);
    expect(song.ready).toBe(false);
    expect(song.diagnostics().playing).toBe(false);
  });
});
