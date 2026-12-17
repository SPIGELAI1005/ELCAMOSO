import "@/test-utils/install-web-audio";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import {
  CHRISTMAS_BELLS_FIRST_DELAY_S,
  CHRISTMAS_BELLS_MAX_VOICES,
  CHRISTMAS_BELL_CLIPS,
  CHRISTMAS_BELL_CREDITS,
  CHRISTMAS_BELL_ROLLING_SAMPLES,
  CHRISTMAS_BELL_URLS,
  ChristmasBellScheduler,
  christmasBellTempo,
  createChristmasBellsOverlay,
} from "@/lib/sound/dsp/christmas-bells-recorded";
import { bellRandom } from "@/lib/sound/dsp/sleigh-bells-overlay";
import { IDLE_STATE } from "@/lib/drive/model";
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

function simulate(seed: number, seconds: number, kmh: number, step = 1 / 60) {
  const s = new ChristmasBellScheduler(bellRandom(seed));
  const evs = [];
  for (let t = 0; t <= seconds; t += step) {
    const ev = s.step(t, kmh);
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
  const isRoll = (e: ReturnType<typeof simulate>[number]) =>
    e.kind === "beat" || e.kind === "offbeat";

  it("keeps the rolling bells off below 5 km/h, with only rare fuller gusts", () => {
    for (const speed of [0, 3, 4.9]) {
      const idle = simulate(1, 120, speed);
      expect(idle.length).toBeGreaterThanOrEqual(3);
      expect(idle.length).toBeLessThanOrEqual(6);
      expect(idle[0]!.t).toBeGreaterThan(14);
      expect(idle.every((e) => e.kind === "gust" && e.gain > 0.9)).toBe(true);
      for (let i = 1; i < idle.length; i++) expect(idle[i]!.t - idle[i - 1]!.t).toBeGreaterThan(18);
    }
    const crawl = simulate(1, 60, 7).filter(isRoll);
    expect(crawl.length).toBeGreaterThan(5);
    expect(crawl[0]!.t).toBeGreaterThan(CHRISTMAS_BELLS_FIRST_DELAY_S);
    expect(Math.max(...crawl.map((e) => e.gain))).toBeLessThan(0.15);
  });

  it("gains pace through 20, 30, 40 and 50 km/h without getting faster indefinitely", () => {
    const speeds = [20, 30, 40, 50];
    expect(speeds.map(christmasBellTempo)).toEqual([60, 70, 80, 90]);
    const counts = speeds.map((kmh) => simulate(7, 120, kmh).filter(isRoll).length);
    expect(counts).toEqual([...counts].sort((a, b) => a - b));
    expect(new Set(counts).size).toBe(4);
    expect(christmasBellTempo(140)).toBe(christmasBellTempo(75));
    expect(christmasBellTempo(NaN)).toBe(40);
  });

  it("varies the little clusters for a long steady cruise without losing the familiar lead", () => {
    const evs = simulate(7, 180, 50);
    expect(evs.every(isRoll)).toBe(true);
    const beats = evs.filter((e) => e.kind === "beat");
    const fills = evs.filter((e) => e.kind === "offbeat");
    expect(beats.length).toBeGreaterThan(30);
    expect(new Set(beats.map((e) => CHRISTMAS_BELL_CLIPS[e.sample]![0]))).toEqual(
      new Set(["sparkle_d"]),
    );
    expect(new Set(fills.map((e) => e.sample)).size).toBeGreaterThanOrEqual(4);
    expect(Math.max(...evs.map((e) => e.gain))).toBeLessThan(0.59);
    const gaps = evs.slice(1).map((e, i) => e.t - evs[i]!.t);
    expect(Math.min(...gaps)).toBeGreaterThan(0.27);
    expect(Math.max(...gaps)).toBeGreaterThan(1.5);
    expect(new Set(gaps.map((gap) => Math.round(gap * 10))).size).toBeGreaterThan(10);
  });

  it("answers a parked rev and a low-speed jolt, not sensor spikes or repeated impulses", () => {
    for (const speed of [0, 9]) {
      const scheduler = new ChristmasBellScheduler(bellRandom(5));
      const evs = [];
      for (let i = 0; i < 10 * 60; i++) {
        const t = i / 60;
        const strong = (t >= 3 && t < 3.65) || (t >= 5 && t < 5.65);
        const drive = strong
          ? { throttle: 0.6, acceleration: speed === 0 ? 0 : 1.8, rpm: 2100 }
          : { throttle: 0, acceleration: i === 132 ? 4 : 0, rpm: 750 };
        const event = scheduler.step(t, speed, drive);
        if (event) evs.push(event);
      }
      const accents = evs.filter((e) => e.kind === "motion");
      expect(accents).toHaveLength(1);
      expect(accents[0]!.t).toBeGreaterThan(3.12);
      expect(accents[0]!.t).toBeLessThan(3.3);
      expect(accents[0]!.gain).toBeGreaterThan(1);
      expect(evs.some((e) => isRoll(e) && e.t > accents[0]!.t && e.t < accents[0]!.t + 1.75)).toBe(
        false,
      );
      expect(scheduler.step(100, speed)).toBeNull();
      expect(scheduler.step(100, speed)).toBeNull();
    }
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

  it("renders a quiet continuous layer from pull-away and fades back to silence when stopped", async () => {
    servePublicFiles();
    const ctx = new OfflineAudioContext(1, 48_000 * 12, 48_000);
    const overlay = createChristmasBellsOverlay(ctx, ctx.destination);
    await overlay.load();
    for (let i = 0; i < 12 * 60; i++) {
      const t = i / 60;
      const speed = t < 2 ? 4 : t < 8 ? 8 : 0;
      overlay.update({ ...IDLE_STATE, speed: speed / 3.6 }, t);
    }
    const { log } = overlay.diagnostics();
    const buf = (await ctx.startRendering()).getChannelData(0);
    const rms = (start: number, end: number) => {
      const window = buf.subarray(start * 48_000, end * 48_000);
      return Math.sqrt(window.reduce((sum, x) => sum + x * x, 0) / window.length);
    };
    expect(rms(0.5, 1.8)).toBe(0);
    expect(log.every((e) => e.t >= 2 && e.t < 8)).toBe(true);
    expect(rms(3.5, 7.5)).toBeGreaterThan(0.00015);
    expect(rms(10, 11)).toBeLessThan(rms(3.5, 7.5) * 0.01);
    overlay.dispose();
  });

  it("loads only rolling samples and keeps scheduling after two offline notes", async () => {
    servePublicFiles();
    const ctx = new OfflineAudioContext(1, 48_000, 48_000);
    const overlay = createChristmasBellsOverlay(ctx, ctx.destination);
    await overlay.load();
    expect(overlay.diagnostics().loaded).toBe(CHRISTMAS_BELL_ROLLING_SAMPLES.length);
    expect(CHRISTMAS_BELL_ROLLING_SAMPLES.length).toBeLessThan(CHRISTMAS_BELL_URLS.length);
    for (let i = 0; i < 10 * 60; i++) overlay.update({ ...IDLE_STATE, speed: 50 / 3.6 }, i / 60);
    expect(overlay.diagnostics().events).toBeGreaterThan(7);
    expect(overlay.diagnostics().skipped).toBe(0);
    for (let i = 10 * 60; i < 30 * 60; i++) {
      overlay.update({ ...IDLE_STATE, speed: 95 / 3.6 }, i / 60);
    }
    expect(overlay.diagnostics().skipped).toBe(0);
    expect(overlay.diagnostics().voices).toBeLessThanOrEqual(CHRISTMAS_BELLS_MAX_VOICES);
    expect(overlay.diagnostics().movement).toBe(true);
    overlay.dispose();
  });
});
