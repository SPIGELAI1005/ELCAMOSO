/**
 * Offline preview of Santa Christmas Sleigh through the real SoundEngine (headless Chrome).
 * Usage: node scripts/render-sleigh-preview.mjs <outDir> <label> [seconds=75] [speeds=0,20,50,100]
 * Writes <outDir>/<label>_<kmh>kmh.wav and <outDir>/<label>_stats.json (render wall time,
 * peak / RMS). Math.random is seeded so two runs are comparable. Objective numbers only.
 */
import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createServer } from "vite";

const [
  outDir = "artifacts/sleigh-preview",
  label = "preview",
  secArg = "75",
  speedArg = "0,20,50,100",
  levelsArg = "{}",
] = process.argv.slice(2);
// e.g. {"jingles":0,"song":0} renders the recorded bed alone
const levels = JSON.parse(levelsArg);
const seconds = Number(secArg);
const speeds = speedArg.split(",").map(Number);

function wav(pcm, rate) {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write("WAVE", 8);
  h.write("fmt ", 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(2, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 4, 28);
  h.writeUInt16LE(4, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

const server = await createServer({ server: { host: "127.0.0.1", port: 0 } });
let browser;
try {
  await server.listen();
  const { port } = server.httpServer.address();
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${port}`, { waitUntil: "domcontentloaded" });
  await mkdir(outDir, { recursive: true });
  const stats = [];
  for (const kmh of speeds) {
    const r = await page.evaluate(
      async ({ kmh, seconds, levels }) => {
        let a = 0x5a17a;
        Math.random = () => {
          a = (a + 0x6d2b79f5) >>> 0;
          let t = a;
          t = Math.imul(t ^ (t >>> 15), t | 1);
          t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
          return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
        const pack = await import("/src/lib/sound/sleigh-pack.ts");
        Object.assign(pack.SLEIGH_LEVELS, levels);
        const { SoundEngine } = await import("/src/lib/sound/engine.ts");
        const { getProfile } = await import("/src/lib/sound/profiles.ts");
        const sr = 48000;
        const ctx = new OfflineAudioContext(2, sr * seconds, sr);
        const engine = new SoundEngine();
        const profile = getProfile("santa-christmas-sleigh");
        engine.setProfile(profile);
        engine.setVolume(0.7);
        const t0 = performance.now();
        await engine.start(profile, {
          context: ctx,
          signature: false,
          seed: 1,
          environmentId: "open",
        });
        await engine.whenSamplesReady();
        // let the one-shot packs finish decoding before the render clock starts
        await new Promise((res) => setTimeout(res, 1500));
        const tStart = performance.now();
        const mps = kmh / 3.6;
        for (let t = 0; t < seconds; t += 1 / 60) {
          engine.setRenderTime(t);
          const ramp = Math.min(1, t / 4);
          engine.update({
            speed: mps * ramp,
            acceleration: 0,
            throttle: kmh > 0 ? 0.25 : 0,
            regen: 0,
            rpm: 0,
            gear: 0,
            load: 0,
            timestamp: Math.round(t * 1000),
            jerk: 0,
            isShifting: false,
            speedNormalized: Math.min(1, (kmh * ramp) / 200),
            accelerationNormalized: 0,
          });
        }
        const tUpdate = performance.now();
        const rendered = await ctx.startRendering();
        const tEnd = performance.now();
        const L = rendered.getChannelData(0),
          R = rendered.getChannelData(1);
        const pcm = new Int16Array(L.length * 2);
        let peak = 0,
          sum = 0;
        for (let i = 0; i < L.length; i++) {
          const l = Math.max(-1, Math.min(1, L[i])),
            r = Math.max(-1, Math.min(1, R[i]));
          peak = Math.max(peak, Math.abs(l), Math.abs(r));
          sum += l * l + r * r;
          pcm[i * 2] = Math.round(l * 32767);
          pcm[i * 2 + 1] = Math.round(r * 32767);
        }
        const bytes = new Uint8Array(pcm.buffer);
        let bin = "";
        for (let i = 0; i < bytes.length; i += 0x8000)
          bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        return {
          b64: btoa(bin),
          peakDb: 20 * Math.log10(peak + 1e-9),
          rmsDb: 10 * Math.log10(sum / (2 * L.length) + 1e-12),
          jingles: engine.sleighJinglesDiagnostics?.() ?? null,
          song: engine.sleighSongDiagnostics?.() ?? null,
          startMs: tStart - t0,
          updateMs: tUpdate - tStart,
          renderMs: tEnd - tUpdate,
        };
      },
      { kmh, seconds, levels },
    );
    const file = path.join(outDir, `${label}_${kmh}kmh.wav`);
    await writeFile(file, wav(Buffer.from(r.b64, "base64"), 48000));
    const { b64, ...rest } = r;
    stats.push({ kmh, seconds, ...rest });
    console.log(file, JSON.stringify(rest));
  }
  await writeFile(path.join(outDir, `${label}_stats.json`), JSON.stringify(stats, null, 1));
} finally {
  await browser?.close();
  await server.close();
}
