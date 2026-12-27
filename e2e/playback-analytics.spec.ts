import { test, expect } from "@playwright/test";
import { seedReadySettings, dismissCookieBanner } from "./helpers";

test("opt-in rendering metrics observe actual parked audition without recording passive catalog views", async ({
  page,
}) => {
  const submitted: unknown[] = [];
  await page.route("**/api/analytics", async (route) => {
    if (route.request().method() !== "POST") return route.fulfill({ json: { available: true } });
    const data = route.request().postDataJSON();
    submitted.push(...data.events);
    return route.fulfill({ json: { ok: true, batchId: data.batchId, events: data.events.length } });
  });
  await seedReadySettings(page, {
    profileId: "racing-v10",
    analyticsEnabled: true,
    demoMotion: false,
  });
  await page.addInitScript(() =>
    localStorage.setItem("elcamoso.telemetry.queue", '[{"meta":{"secret":"discard-me"}}]'),
  );
  await page.goto("/sounds", { waitUntil: "domcontentloaded" });
  await dismissCookieBanner(page);
  await expect(page.locator("#app-root")).toHaveAttribute("data-hydrated", "true", {
    timeout: 30000,
  });
  await expect.poll(() => submitted.length).toBeGreaterThan(0);
  expect(await page.evaluate(() => localStorage.getItem("elcamoso.telemetry.queue"))).toBeNull();
  const events = async () => {
    const queued = await page.evaluate(
      () =>
        new Promise<unknown[]>((resolve, reject) => {
          const o = indexedDB.open("elcamoso-analytics-v2", 1);
          o.onerror = () => reject(o.error);
          o.onsuccess = () => {
            const db = o.result;
            const tx = db.transaction("outbox", "readonly");
            const r = tx.objectStore("outbox").get("state");
            r.onsuccess = () =>
              resolve([...(r.result?.pending?.events ?? []), ...(r.result?.events ?? [])]);
            tx.oncomplete = () => db.close();
          };
        }),
    );
    return [...submitted, ...queued] as { t: string; p?: Record<string, unknown> }[];
  };
  expect((await events()).some((e) => e.t.startsWith("playback_"))).toBe(false);
  await page.getByRole("button", { name: "Preview GT V8", exact: true }).click();
  await expect(page.getByRole("button", { name: /GT V8.*Listening/ })).toBeVisible({
    timeout: 15000,
  });
  await expect
    .poll(
      async () =>
        (await events()).some(
          (e) =>
            e.t === "playback_start" &&
            e.p?.["profileId"] === "gt-v8" &&
            e.p?.["kind"] === "audition",
        ),
      { timeout: 10000 },
    )
    .toBe(true);
  await page.getByRole("button", { name: "Stop", exact: true }).first().click();
  await expect
    .poll(async () =>
      (await events()).some(
        (e) => e.t === "playback_time" && e.p?.["profileId"] === "gt-v8" && Number(e.p?.["ms"]) > 0,
      ),
    )
    .toBe(true);
  const result = await events();
  expect(result.filter((e) => e.t === "playback_start")).toHaveLength(1);
  expect(result.some((e) => e.t === "playback_end" && e.p?.["kind"] === "audition")).toBe(true);
  expect(result.some((e) => e.t === "sound_listen")).toBe(false);
});
