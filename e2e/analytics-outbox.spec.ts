import { test, expect } from "@playwright/test";

test("usage insights retries the identical batch after reload and clears on opt-out", async ({
  page,
}) => {
  const requests: Record<string, unknown>[] = [];
  let acknowledge = false;
  await page.route("**/api/analytics", async (route) => {
    if (route.request().method() !== "POST") return route.fulfill({ json: { available: true } });
    const body = route.request().postDataJSON();
    requests.push(body);
    if (!acknowledge) return route.fulfill({ status: 503, json: { error: "Unavailable" } });
    return route.fulfill({ json: { ok: true, batchId: body.batchId, events: body.events.length } });
  });
  await page.addInitScript(() => {
    if (sessionStorage.getItem("analytics-test")) return;
    sessionStorage.setItem("analytics-test", "1");
    localStorage.setItem(
      "elcamoso.settings",
      JSON.stringify({ analyticsEnabled: true, cloudEnabled: false, language: "en" }),
    );
    localStorage.setItem("elcamoso-cookie-consent-v1", "essential");
    localStorage.setItem(
      "elcamoso.analytics.queue.v1",
      JSON.stringify([{ t: "client_error", p: { msg: "secret" } }]),
    );
  });
  await page.clock.install();
  await page.goto("/drive", { waitUntil: "domcontentloaded" });
  await expect(page.locator("#app-root")).toHaveAttribute("data-hydrated", "true", {
    timeout: 30000,
  });
  await expect.poll(() => requests.length).toBe(1);
  const readState = () =>
    page.evaluate(
      () =>
        new Promise<{
          pending?: { batchId: string };
          events: unknown[];
          failures: number;
          nextAttempt: number;
        }>((resolve, reject) => {
          const open = indexedDB.open("elcamoso-analytics-v2", 1);
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const db = open.result;
            const tx = db.transaction("outbox", "readonly");
            const req = tx.objectStore("outbox").get("state");
            req.onsuccess = () => resolve(req.result);
            tx.oncomplete = () => db.close();
            tx.onerror = () => reject(tx.error);
          };
        }),
    );
  await expect.poll(async () => (await readState()).failures).toBe(1);
  expect(requests[0]?.["version"]).toBe(2);
  expect(JSON.stringify(requests[0])).not.toContain("secret");
  const first = requests[0];
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("#app-root")).toHaveAttribute("data-hydrated", "true", {
    timeout: 30000,
  });
  acknowledge = true;
  await page.clock.fastForward(125_000);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => requests.length).toBe(2);
  expect(requests[1]).toEqual(first);
  await expect.poll(async () => (await readState()).pending).toBeUndefined();
  // Reload's session event remains queued, and opt-out discards it immediately.
  expect((await readState()).events.length).toBeGreaterThan(0);
  await page.evaluate(() => {
    const settings = JSON.parse(localStorage.getItem("elcamoso.settings") ?? "{}");
    localStorage.setItem(
      "elcamoso.settings",
      JSON.stringify({ ...settings, analyticsEnabled: false }),
    );
    window.dispatchEvent(new CustomEvent("elcamoso:settings"));
  });
  await expect.poll(async () => (await readState()).events.length).toBe(0);
  await page.clock.fastForward(20 * 60_000);
  expect(requests).toHaveLength(2);
});
