import { expect, test } from "@playwright/test";
import { seedReadySettings } from "./helpers";
const id = "time-machine-eras";
const name = "Time Machine · Journey Through the Eras";

test("Era Journey is separate from original Time Machine and guest audition is bounded", async ({
  page,
}) => {
  await seedReadySettings(page, { profileId: "racing-v10" });
  await page.goto("/sounds", { waitUntil: "domcontentloaded" });
  await expect(page.locator("#app-root")).toHaveAttribute("data-hydrated", "true", {
    timeout: 30000,
  });
  await expect(
    page.getByRole("button", { name: "Preview Time Machine", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: `Preview ${name}`, exact: true }).click();
  await expect(page.getByTestId("catalog-preview-notice")).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Journey Through the Eras.*Listening/ }),
  ).toBeVisible({ timeout: 15000 });
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("elcamoso.settings") ?? "{}").profileId,
    ),
  ).toBe("racing-v10");
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("elcamoso.recent-sounds.v1") ?? "[]")[0],
    ),
  ).toBe(id);
});

test("journey active cockpit shows the audible era, actual road speed and accessible Stop", async ({
  page,
}) => {
  await seedReadySettings(page, { profileId: id, demoMotion: true });
  await page.clock.setFixedTime(new Date("2026-09-01T10:00:00Z"));
  await page.addInitScript(() => localStorage.setItem("elcamoso.driveDisplaySize.v1", "2"));
  await page.setViewportSize({ width: 850, height: 480 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/drive?cockpit=1", { waitUntil: "domcontentloaded" });
  await expect(page.locator("#app-root")).toHaveAttribute("data-hydrated", "true", {
    timeout: 30000,
  });
  await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Start Drive", exact: true }).click();
  const cockpit = page.getByTestId("drive-cockpit");
  await expect(cockpit.getByTestId("signature-drive-instrument")).toHaveAttribute(
    "data-signature-theme",
    "chronograph",
    { timeout: 25000 },
  );
  await expect(cockpit.getByTestId("era-journey-year")).toHaveText("1700 · Autumn");
  await expect(cockpit.getByTestId("era-journey-source")).toHaveText("Romanian Carriage");
  await expect(cockpit.getByRole("button", { name: "Gear up" })).toHaveCount(0);
  const stop = cockpit.getByRole("button", { name: "Stop Drive", exact: true });
  await expect(stop).toBeInViewport();
  expect((await stop.boundingBox())!.height).toBeGreaterThanOrEqual(64);
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("elcamoso.settings") ?? "{}").profileId,
    ),
  ).toBe(id);
  await stop.click();
  await expect(cockpit).toHaveCount(0, { timeout: 20000 });
});
