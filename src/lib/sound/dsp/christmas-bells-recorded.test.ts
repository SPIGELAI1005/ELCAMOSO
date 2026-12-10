import "@/test-utils/install-web-audio";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import {
  ChristmasBellScheduler,
  XMAS_BELLS_FIRST_DELAY_S,
  XMAS_BELLS_INTERVAL_S,
  XMAS_BELLS_PITCH_RANGE,
  XMAS_BELL_URLS,
  createChristmasBellsOverlay,
} from "@/lib/sound/dsp/christmas-bells-recorded";
import { bellRandom } from "@/lib/sound/dsp/sleigh-bells-overlay";
import { SoundEngine } from "@/lib/sound/engine";
import { getProfile } from "@/lib/sound/profiles";

const at = (kmh: number) =>
  ({
    speed: kmh / 3.6,
    acceleration: 0,
    throttle: 0,
    regen: 0,
    rpm: 800,
    gear: 1,
    load: 0.1,
    timestamp: 0,
    jerk: 0,
    isShifting: false,
    speedNormalized: 0,
    accelerationNormalized: 0,
  }) as never;
void at;

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});
function servePublicFiles() {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    const bytes = readFileSync("public" + url);
    return new Response(bytes, { status: 200 });
  }) as typeof fetch;
}

function simulate(seed: number, seconds: number, step = 1 / 60) {
  const s = new ChristmasBellScheduler(bellRandom(seed), XMAS_BELL_URLS.length);
  const evs = [];
  for (let t = 0; t <= seconds; t += step) {
    const ev = s.step(t);
    if (ev) evs.push(ev);
  }
  return evs;
}

describe("recorded Christmas bells scheduler", () => {
  it("rings at random gaps of 6-15 s after a first bell at 3-6 s", () => {
    for (const seed of [1, 2, 3, 99, 12345]) {
      const evs = simulate(seed, 900);
      expect(evs.length).toBeGreaterThan(0);
      const first = evs[0]!.t;
      expect(first).toBeGreaterThanOrEqual(XMAS_BELLS_FIRST_DELAY_S[0]);
      expect(first).toBeLessThanOrEqual(XMAS_BELLS_FIRST_DELAY_S[1] + 0.02);
      const gaps = evs.slice(1).map((e, i) => e.t - evs[i]!.t);
      for (const g of gaps) {
        expect(g).toBeGreaterThanOrEqual(XMAS_BELLS_INTERVAL_S[0] - 1e-6);
        expect(g).toBeLessThanOrEqual(XMAS_BELLS_INTERVAL_S[1] + 0.02);
      }
      // not a fixed timer: gaps vary
      expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(3);
      const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
      expect(mean).toBeGreaterThan(9);
      expect(mean).toBeLessThan(12);
    }
  });

  it("varies the sample (no immediate repeat) and adds slight pitch and volume variation", () => {
    const evs = simulate(7, 1800);
    for (let i = 1; i < evs.length; i++) expect(evs[i]!.sample).not.toBe(evs[i - 1]!.sample);
    expect(new Set(evs.map((e) => e.sample)).size).toBe(XMAS_BELL_URLS.length);
    for (const e of evs) {
      expect(Math.abs(e.rate - 1)).toBeLessThanOrEqual(XMAS_BELLS_PITCH_RANGE + 1e-9);
      const db = 20 * Math.log10(e.gain);
      expect(Math.abs(db)).toBeLessThanOrEqual(1.5 + 1e-9);
    }
    expect(new Set(evs.map((e) => e.rate.toFixed(4))).size).toBeGreaterThan(10);
  });
});

describe("recorded Christmas bells in the real engine", { timeout: 60000 }, () => {
  async function started(id: string) {
    servePublicFiles();
    const engine = new SoundEngine();
    const ctx = new OfflineAudioContext(2, 48_000 * 2, 48_000);
    engine.setProfile(getProfile(id));
    await engine.start(getProfile(id), {
      context: ctx as never,
      signature: false,
      seed: 1,
      environmentId: "open",
    });
    return engine;
  }

  it("Santa V8 Sleigh gets the recorded bells and keeps the existing sleigh bells", async () => {
    const engine = await started("santa-sleigh");
    expect(engine.christmasBellsDiagnostics()?.connected).toBe(true);
    expect(engine.sleighBellsDiagnostics()?.connected).toBe(true);
  });

  it("Santa Christmas Sleigh, the plain V8 and Police Patrol get no recorded Christmas bells", async () => {
    for (const id of ["santa-christmas-sleigh", "american-muscle-v8", "police-patrol"]) {
      expect((await started(id)).christmasBellsDiagnostics(), id).toBeNull();
    }
  });

  it("loads all seven bell samples", async () => {
    servePublicFiles();
    const ctx = new OfflineAudioContext(1, 48_000, 48_000);
    const overlay = createChristmasBellsOverlay(ctx, ctx.destination);
    await overlay.load();
    expect(overlay.diagnostics().loaded).toBe(XMAS_BELL_URLS.length);
    overlay.dispose();
  });
});
