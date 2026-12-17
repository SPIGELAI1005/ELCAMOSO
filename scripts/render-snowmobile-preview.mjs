/**
 * Offline previews + cost counters for the Snowmobile sound profile (production SoundEngine,
 * Chrome OfflineAudioContext). The speed curves mimic the car path: measured acceleration is 0,
 * the GPS-style estimate is in accelerationEstimated.
 *
 * Usage: SNOW_OUT=/path SNOW_LABEL=before node scripts/render-snowmobile-preview.mjs
 * Optional: SNOW_CHROMIUM=/path/to/chrome SNOW_SCENARIO=full-drive SNOW_REPEATS=1.
 * Does not claim anything about how it sounds: it only writes WAVs and objective numbers.
 */
import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createServer } from "vite";

const OUT = path.resolve(process.env.SNOW_OUT ?? "artifacts/snowmobile");
const LABEL = process.env.SNOW_LABEL ?? "run";
const REPEATS = Number(process.env.SNOW_REPEATS ?? 3);
const EXECUTABLE = process.env.SNOW_CHROMIUM;
const SCENARIO = process.env.SNOW_SCENARIO;
const PROFILE = process.env.SNOW_PROFILE ?? "snowmobile";

const SCENARIOS = {
  idle: { dur: 8, speed: () => 0 },
  "pull-away": { dur: 10, speed: (t) => (t < 1 ? 0 : 75 * (1 - Math.exp(-(t - 1) / 3.2))) },
  cruise: { dur: 10, speed: (t) => (t < 1 ? 60 + 20 * t : 80) },
  "slow-down": {
    dur: 11,
    speed: (t) => (t < 1 ? 90 : Math.max(0, 90 - 12 * (t - 1) - 0.4 * (t - 1) ** 2 * 0)),
  },
  "steady-20kmh": { dur: 6, speed: () => 20 },
  "steady-40kmh": { dur: 6, speed: () => 40 },
  "steady-60kmh": { dur: 6, speed: () => 60 },
  "steady-90kmh": { dur: 6, speed: () => 90 },
  "progressive-drive": {
    dur: 28,
    speed: (t) => {
      if (t < 2) return 0;
      if (t < 7) return (t - 2) * 6;
      if (t < 11) return 30;
      if (t < 19) return 30 + (t - 11) * 7.5;
      if (t < 22) return 90;
      return Math.max(0, 90 - (t - 22) * 20);
    },
  },
  "comparison-drive": {
    dur: 18,
    speed: (t) => {
      const elapsed = Math.max(0, Math.min(7, t - 2));
      const cruise = 82 * (1 - Math.exp(-7 / 3.2));
      return t < 11
        ? 82 * (1 - Math.exp(-elapsed / 3.2))
        : Math.max(0, cruise * (1 - (t - 11) / 5));
    },
  },
  "full-drive": {
    dur: 40,
    speed: (t) => {
      if (t < 4) return 0;
      if (t < 16) return 90 * (1 - Math.exp(-(t - 4) / 3.6));
      if (t < 26) return 90 * (1 - Math.exp(-(16 - 4) / 3.6)) + 0;
      if (t < 36) return Math.max(0, 89.5 * (1 - (t - 26) / 8.5));
      return 0;
    },
  },
};

const server = await createServer({ server: { host: "127.0.0.1", port: 0 }, logLevel: "error" });
let browser;
try {
  await server.listen();
  const address = server.httpServer?.address();
  const origin = "http://127.0.0.1:" + address.port;
  browser = await chromium.launch(
    EXECUTABLE
      ? { executablePath: EXECUTABLE, headless: true }
      : { channel: "chrome", headless: true },
  );
  const page = await browser.newPage();
  await page.goto(origin, { waitUntil: "domcontentloaded" });
  await mkdir(OUT, { recursive: true });
  const summary = {};
  if (SCENARIO && !Object.hasOwn(SCENARIOS, SCENARIO)) {
    throw new Error("Unknown scenario: " + SCENARIO);
  }
  for (const [name, sc] of Object.entries(SCENARIOS)) {
    if (SCENARIO && name !== SCENARIO) continue;
    const speedTable = [];
    for (let t = 0; t < sc.dur; t += 1 / 60) speedTable.push(sc.speed(t));
    const runs = [];
    let wav = null;
    for (let r = 0; r < REPEATS; r += 1) {
      const res = await page.evaluate(
        async ({ profileId, speedTable, dur }) => {
          const { SoundEngine } = await import("/src/lib/sound/engine.ts");
          const { getProfile } = await import("/src/lib/sound/profiles.ts");
          const { computeDriveState, IDLE_STATE } = await import("/src/lib/drive/model.ts");
          const SR = 48000;
          const counts = {};
          const wrap = (proto, names) => {
            for (const n of names) {
              const orig = proto[n];
              proto[n] = function (...a) {
                counts[n] = (counts[n] ?? 0) + 1;
                return orig.apply(this, a);
              };
            }
          };
          wrap(BaseAudioContext.prototype, [
            "createOscillator",
            "createBufferSource",
            "createGain",
            "createBiquadFilter",
            "createStereoPanner",
            "createWaveShaper",
            "createConvolver",
            "createDelay",
            "createDynamicsCompressor",
            "createConstantSource",
            "createAnalyser",
          ]);
          const ctx = new OfflineAudioContext(2, Math.ceil(SR * dur), SR);
          const engine = new SoundEngine();
          engine.setVolume(0.7);
          const profile = getProfile(profileId);
          await engine.start(profile, {
            context: ctx,
            signature: false,
            seed: 0x454c4341,
            environmentId: "open",
          });
          await engine.whenSamplesReady?.();
          const createdAtBuild = { ...counts };
          let buildTotal = 0;
          for (const k of Object.keys(createdAtBuild)) buildTotal += createdAtBuild[k];
          const created0 = { ...counts };
          const t0 = performance.now();
          let prev = IDLE_STATE;
          let lastSpeed = speedTable[0] / 3.6;
          let accSm = 0;
          const dt = 1 / 60;
          speedTable.forEach((kmh, i) => {
            const v = kmh / 3.6;
            const rawA = (v - lastSpeed) / dt;
            accSm += (rawA - accSm) * 0.06;
            lastSpeed = v;
            const state = computeDriveState({
              speed: v,
              acceleration: 0,
              previous: prev,
              profile,
              dt,
            });
            state.accelerationEstimated = accSm;
            prev = state;
            engine.setRenderTime(i * dt);
            engine.update(state);
          });
          const updateMs = performance.now() - t0;
          const t1 = performance.now();
          const buf = await ctx.startRendering();
          const renderMs = performance.now() - t1;
          const L = buf.getChannelData(0);
          const R = buf.getChannelData(1);
          const mono = new Float32Array(L.length);
          for (let i = 0; i < L.length; i += 1) mono[i] = (L[i] + R[i]) * 0.5;
          // WAV 16-bit stereo
          const bytes = new Uint8Array(44 + L.length * 4);
          const dv = new DataView(bytes.buffer);
          const tx = (o, s) => {
            for (let i = 0; i < s.length; i += 1) dv.setUint8(o + i, s.charCodeAt(i));
          };
          tx(0, "RIFF");
          dv.setUint32(4, bytes.length - 8, true);
          tx(8, "WAVEfmt ");
          dv.setUint32(16, 16, true);
          dv.setUint16(20, 1, true);
          dv.setUint16(22, 2, true);
          dv.setUint32(24, SR, true);
          dv.setUint32(28, SR * 4, true);
          dv.setUint16(32, 4, true);
          dv.setUint16(34, 16, true);
          tx(36, "data");
          dv.setUint32(40, L.length * 4, true);
          let o = 44;
          let peak = 0;
          for (let i = 0; i < L.length; i += 1) {
            for (const ch of [L, R]) {
              const s = Math.max(-1, Math.min(1, ch[i]));
              peak = Math.max(peak, Math.abs(ch[i]));
              dv.setInt16(o, s < 0 ? s * 32768 : s * 32767, true);
              o += 2;
            }
          }
          let bin = "";
          for (let i = 0; i < bytes.length; i += 0x8000)
            bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
          const created = {};
          for (const k of Object.keys(counts)) created[k] = counts[k] - (created0[k] ?? 0);
          let total = 0;
          for (const k of Object.keys(created)) total += created[k];
          return {
            wavBase64: btoa(bin),
            updateMs,
            renderMs,
            peak,
            createdAfterStart: created,
            createdTotalAfterStart: total,
            createdAtBuild: buildTotal,
            backend: engine.getActiveBackend(),
            snowmobileEvents: engine.getSnowmobileDiagnostics()?.recentOneShots ?? [],
          };
        },
        { profileId: PROFILE, speedTable, dur: sc.dur },
      );
      wav ??= res.wavBase64;
      delete res.wavBase64;
      runs.push(res);
    }
    await writeFile(path.join(OUT, LABEL + "_" + name + ".wav"), Buffer.from(wav, "base64"));
    const med = (k) => runs.map((x) => x[k]).sort((a, b) => a - b)[Math.floor(runs.length / 2)];
    summary[name] = {
      durationS: sc.dur,
      backend: runs[0].backend,
      snowmobileEvents: runs[0].snowmobileEvents,
      updateMsMedian: med("updateMs"),
      renderMsMedian: med("renderMs"),
      realtimeFactor: (sc.dur * 1000) / (med("renderMs") + med("updateMs")),
      peak: runs[0].peak,
      createdAfterStart: runs[0].createdAfterStart,
      createdTotalAfterStart: runs[0].createdTotalAfterStart,
      createdAtBuild: runs[0].createdAtBuild,
    };
    console.log(name, JSON.stringify(summary[name]));
  }
  await writeFile(path.join(OUT, LABEL + "_cost.json"), JSON.stringify(summary, null, 2));
} finally {
  await browser?.close();
  await server.close();
}
