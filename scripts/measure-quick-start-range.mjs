// Optional local benchmark: VERCEL_ENV=preview npm run build, then
// VERCEL_ENV=preview node scripts/measure-quick-start-range.mjs
// Starts a loopback-only server; never calls production or signed media.
import { chromium } from "playwright";
import { serve } from "srvx/node";
import { serveStatic } from "srvx/static";
import { createReadStream, statSync } from "node:fs";
import { Readable } from "node:stream";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const root = resolve(".");
const sample = root + "/.vercel/output/static/demos/feel-a-machine.m4a";
const size = statSync(sample).size;
const app = (
  await import(pathToFileURL(root + "/.vercel/output/functions/__server.func/index.mjs").href)
).default;
const staticFetch = serveStatic({ dir: root + "/.vercel/output/static" });
let rangeEnabled = true,
  requests = [];
const server = serve({
  hostname: "127.0.0.1",
  port: 0,
  fetch: async (req) => {
    const p = new URL(req.url).pathname;
    if (p === "/demos/feel-a-machine.m4a") {
      const range = req.headers.get("range");
      let lo = 0,
        hi = size - 1,
        status = 200;
      if (rangeEnabled && range) {
        const m = range.match(/^bytes=(\d*)-(\d*)$/);
        if (!m) return new Response(null, { status: 416 });
        if (!m[1]) lo = Math.max(0, size - Number(m[2]));
        else {
          lo = Number(m[1]);
          if (m[2]) hi = Math.min(size - 1, Number(m[2]));
        }
        if (lo > hi || lo >= size)
          return new Response(null, {
            status: 416,
            headers: { "content-range": `bytes */${size}` },
          });
        status = 206;
      }
      requests.push({ range, status, bytes: hi - lo + 1 });
      const headers = {
        "content-type": "audio/mp4",
        "content-length": String(hi - lo + 1),
        "cache-control": "public, max-age=3600",
        ...(rangeEnabled ? { "accept-ranges": "bytes" } : {}),
        ...(status === 206 ? { "content-range": `bytes ${lo}-${hi}/${size}` } : {}),
      };
      return new Response(
        req.method === "HEAD"
          ? null
          : Readable.toWeb(createReadStream(sample, { start: lo, end: hi })),
        { status, headers },
      );
    }
    const r = await staticFetch(req, () => app.fetch(req));
    if (p.endsWith(".m4a")) r.headers.set("content-type", "audio/mp4");
    if (p.endsWith(".avif")) r.headers.set("content-type", "image/avif");
    if (p.startsWith("/assets/") || p.startsWith("/hero/opt/"))
      r.headers.set("cache-control", "public, max-age=31536000, immutable");
    return r;
  },
});
await server.ready();
let browser;
try {
  browser = await chromium.launch({
    ...(process.env["ELCAMOSO_CHROMIUM_PATH"]
      ? { executablePath: process.env["ELCAMOSO_CHROMIUM_PATH"] }
      : {}),
    headless: true,
    args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"],
  });
  for (const mode of [false, true, true, false]) {
    rangeEnabled = mode;
    requests = [];
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      serviceWorkers: "block",
      reducedMotion: "reduce",
    });
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      localStorage.setItem("elcamoso-cookie-consent-v1", "essential");
      localStorage.setItem(
        "elcamoso.settings",
        JSON.stringify({
          language: "en",
          profileId: "racing-v10",
          analyticsEnabled: false,
          cloudEnabled: false,
        }),
      );
    });
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 100,
      downloadThroughput: 200000,
      uploadThroughput: 75000,
    });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 3 });
    await page.goto(new URL("/drive?setup=1", server.url).href, {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    await page.locator("#app-root[data-hydrated=true]").waitFor({ timeout: 60000 });
    const button = page.getByRole("button", { name: /Listen without GPS/i });
    await button.first().waitFor();
    const click = Date.now();
    await button.first().click();
    let ms = null,
      error = null;
    try {
      await page.getByText("Sample playing", { exact: false }).first().waitFor({ timeout: 18000 });
      ms = Date.now() - click;
    } catch (e) {
      error = String(e).slice(0, 200);
    }
    console.log(JSON.stringify({ rangeEnabled: mode, ms, requests, error }));
    await ctx.close();
  }
} finally {
  await browser?.close();
  await server.close(true);
}
