import assert from "node:assert/strict";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { serve } from "srvx/node";
import { serveStatic } from "srvx/static";

const root = resolve(".vercel/output/static");
const app = (await import("../.vercel/output/functions/__server.func/index.mjs")).default;
const staticFetch = serveStatic({ dir: root });
const requests = [];
const server = serve({
  hostname: "127.0.0.1",
  port: 0,
  fetch: async (req) => {
    const path = new URL(req.url).pathname;
    requests.push(path);
    const res = await staticFetch(req, () => app.fetch(req));
    if (path.endsWith(".m4a")) res.headers.set("content-type", "audio/mp4");
    if (path.endsWith(".avif")) res.headers.set("content-type", "image/avif");
    if (path.startsWith("/assets/"))
      res.headers.set("cache-control", "public, max-age=31536000, immutable");
    return res;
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
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    serviceWorkers: "allow",
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  await page.addInitScript(() => {
    if (!localStorage.getItem("elcamoso.settings"))
      localStorage.setItem(
        "elcamoso.settings",
        JSON.stringify({
          profileId: "racing-v10",
          onboarded: true,
          safetyAcknowledged: true,
          driveCount: 1,
          language: "en",
          analyticsEnabled: false,
          cloudEnabled: false,
        }),
      );
    localStorage.setItem("elcamoso-cookie-consent-v1", "essential");
  });
  const rootUrl = server.url;
  const start = Date.now();
  await page.goto(new URL("/settings?workspace=driving", rootUrl).href, {
    waitUntil: "domcontentloaded",
  });
  await page.locator("#app-root[data-hydrated=true]").waitFor({ timeout: 30_000 });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, undefined, {
    timeout: 15_000,
  });
  const controlledMs = Date.now() - start;
  const panel = page.getByTestId("offline-preparation");
  const button = panel.getByRole("button", { name: "Prepare offline", exact: true });
  await button.waitFor();
  await page.waitForFunction(
    () => !document.querySelector('[data-testid="offline-preparation"] button')?.disabled,
    undefined,
    { timeout: 15_000 },
  );
  assert.equal(
    requests.filter((p) => p.startsWith("/sample-packs/recorded/")).length,
    0,
    "fresh service worker install must not download recorded banks",
  );
  await button.click();
  await panel.getByRole("button", { name: "Cancel", exact: true }).waitFor();
  await panel.getByRole("button", { name: "Cancel", exact: true }).click();
  await panel
    .getByText("Download cancelled. Saved sound banks can be reused.")
    .waitFor({ timeout: 30_000 });
  await button.click();
  await panel
    .getByText("Core app and recorded banks prepared on this device.")
    .waitFor({ timeout: 240_000 });
  assert.match(await panel.innerText(), /104\/104/);
  const info = await page.evaluate(async () => {
    const cache = await caches.open("elcamoso-shell-v92");
    return {
      pointer: await (await cache.match("/__elcamoso_offline_pointer__"))?.json(),
      audio: (await cache.keys()).filter((r) => r.url.includes("/sample-packs/recorded/")).length,
    };
  });
  assert.equal(info.audio, 103);
  assert(info.pointer.assets.length > 100);
  await context.setOffline(true);
  for (const path of ["/drive", "/sounds"]) {
    await page.goto(new URL(path, rootUrl).href, {
      waitUntil: "domcontentloaded",
      timeout: 30_000,
    });
    await page.locator("#app-root[data-hydrated=true]").waitFor({ timeout: 30_000 });
  }
  await page.getByRole("button", { name: "Preview GT V8", exact: true }).click();
  await page.getByRole("button", { name: /GT V8.*Listening/ }).waitFor({ timeout: 20000 });
  await page.getByRole("button", { name: "Stop", exact: true }).first().click();
  assert.equal(
    await page.evaluate(
      async () => (await fetch("/sample-packs/recorded/coyote-v2/coyote_v2_4_bank.m4a")).ok,
    ),
    true,
  );
  assert.equal(
    await page.evaluate(async () =>
      fetch("/api/account").then(
        () => false,
        () => true,
      ),
    ),
    true,
    "API must remain network-only",
  );
  console.log(
    `Built offline browser passed: worker controlled in ${controlledMs} ms; cancel/retry, 103 recorded files, complete core, offline direct Drive/Discover and real engine audition state, no API cache.`,
  );
  await context.close();
} finally {
  await browser?.close();
  await server.close(true);
}
