import "@/test-utils/install-web-audio";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import {
  CHRISTMAS_BELLS_FIRST_DELAY_S,
  CHRISTMAS_BELLS_GAIN_RANGE_DB,
  CHRISTMAS_BELLS_INTERVAL_S,
  CHRISTMAS_BELLS_MAX_VOICES,
  CHRISTMAS_BELLS_PITCH_RANGE,
  CHRISTMAS_BELL_CLIPS,
  CHRISTMAS_BELL_CREDITS,
  CHRISTMAS_BELL_URLS,
  ChristmasBellScheduler,
  createChristmasBellsOverlay,
} from "@/lib/sound/dsp/christmas-bells-recorded";
import { bellRandom } from "@/lib/sound/dsp/sleigh-bells-overlay";
import { SoundEngine } from "@/lib/sound/engine";
import { getProfile } from "@/lib/sound/profiles";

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
  const s = new ChristmasBellScheduler(bellRandom(seed));
  const evs = [];
  for (let t = 0; t <= seconds; t += step) {
    const ev = s.step(t);
    if (ev) evs.push(ev);
  }
  return evs;
}

describe("Christmas jingle bell samples", () => {
  it("are small shared mono files, jingles and sparkles only (no church / hand / low chime bells)", () => {
    const dir = "public/sample-packs/recorded/christmas-bells-v1";
    const files = readdirSync(dir).sort();
    expect(files).toEqual(CHRISTMAS_BELL_CLIPS.map(([n]) => n + ".m4a").sort());
    for (const f of files) expect(f).toMatch(/^(shake_(long|mid|short)|sparkle|glock)_[a-z]\.m4a$/);
    const total = files.reduce((a, f) => a + statSync(dir + "/" + f).size, 0);
    expect(total).toBeLessThan(300_000);
    expect(existsSync("public/sample-packs/recorded/xmas-bells-v1")).toBe(false);
    expect(CHRISTMAS_BELL_URLS.length).toBeGreaterThanOrEqual(12);
  });

  it("credits only CC0 / public-domain sources", () => {
    expect(CHRISTMAS_BELL_CREDITS.length).toBeGreaterThanOrEqual(3);
    for (const c of CHRISTMAS_BELL_CREDITS) {
      expect(c.licence, c.title).toMatch(/^(CC0|Public domain)/);
      expect(c.sourceUrl).toMatch(/^https:\/\//);
    }
  });
});

describe("Christmas jingle bell scheduler", () => {
  it("rings at random gaps of 6-15 s after a first bell at 3-6 s", () => {
    for (const seed of [1, 2, 3, 99, 12345]) {
      const evs = simulate(seed, 900);
      expect(evs.length).toBeGreaterThan(0);
      const first = evs[0]!.t;
      expect(first).toBeGreaterThanOrEqual(CHRISTMAS_BELLS_FIRST_DELAY_S[0]);
      expect(first).toBeLessThanOrEqual(CHRISTMAS_BELLS_FIRST_DELAY_S[1] + 0.02);
      const gaps = evs.slice(1).map((e, i) => e.t - evs[i]!.t);
      for (const g of gaps) {
        expect(g).toBeGreaterThanOrEqual(CHRISTMAS_BELLS_INTERVAL_S[0] - 1e-6);
        expect(g).toBeLessThanOrEqual(CHRISTMAS_BELLS_INTERVAL_S[1] + 0.02);
      }
      expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(3);
      const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
      expect(mean).toBeGreaterThan(9);
      expect(mean).toBeLessThan(12);
    }
  });

  it("varies the sample (no immediate repeat, all used) with slight pitch and volume variation", () => {
    const evs = simulate(7, 3600);
    for (let i = 1; i < evs.length; i++) expect(evs[i]!.sample).not.toBe(evs[i - 1]!.sample);
    expect(new Set(evs.map((e) => e.sample)).size).toBe(CHRISTMAS_BELL_URLS.length);
    for (const e of evs) {
      expect(Math.abs(e.rate - 1)).toBeLessThanOrEqual(CHRISTMAS_BELLS_PITCH_RANGE + 1e-9);
      expect(Math.abs(20 * Math.log10(e.gain))).toBeLessThanOrEqual(
        CHRISTMAS_BELLS_GAIN_RANGE_DB + 1e-9,
      );
    }
    expect(new Set(evs.map((e) => e.rate.toFixed(4))).size).toBeGreaterThan(10);
  });

  it("favours the shakes over the single glockenspiel notes", () => {
    const evs = simulate(11, 36_000);
    const count = (prefix: string) =>
      evs.filter((e) => CHRISTMAS_BELL_CLIPS[e.sample]![0].startsWith(prefix)).length;
    expect(count("shake")).toBeGreaterThan(count("glock") * 3);
    expect(count("glock")).toBeGreaterThan(0);
  });
});

describe("Christmas jingle bells in the real engine", { timeout: 60000 }, () => {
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

  it("Santa V8 Sleigh gets the recorded jingle bells and no synthesised sleigh bells", async () => {
    const engine = await started("santa-sleigh");
    expect(engine.christmasBellsDiagnostics()?.connected).toBe(true);
    expect(engine.sleighBellsDiagnostics()).toBeNull();
  });

  it("Santa Christmas Sleigh, the plain V8 and Police Patrol get no recorded jingle bells", async () => {
    for (const id of ["santa-christmas-sleigh", "american-muscle-v8", "police-patrol"]) {
      expect((await started(id)).christmasBellsDiagnostics(), id).toBeNull();
    }
  });

  it("loads all samples and allows at most 2 at once", async () => {
    servePublicFiles();
    const ctx = new OfflineAudioContext(1, 48_000, 48_000);
    const overlay = createChristmasBellsOverlay(ctx, ctx.destination);
    await overlay.load();
    expect(overlay.diagnostics().loaded).toBe(CHRISTMAS_BELL_URLS.length);
    expect(CHRISTMAS_BELLS_MAX_VOICES).toBe(2);
    overlay.dispose();
  });
});
