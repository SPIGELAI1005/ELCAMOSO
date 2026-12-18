import { expect, test } from "@playwright/test";
import { seedReadySettings } from "./helpers";

test("Drive display size changes the controls, persists, and stays fixed during a drive", async ({
  page,
}) => {
  await seedReadySettings(page, { profileId: "gt-v8", favourites: ["gt-v8"] });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/drive?cockpit=1", { waitUntil: "domcontentloaded" });
  await expect(page.locator("#app-root")).toHaveAttribute("data-hydrated", "true", {
    timeout: 30000,
  });

  const picker = page.getByRole("group", { name: "Drive display size" });
  const start = page.getByRole("button", { name: "Start Drive", exact: true });
  const normal = (await start.boundingBox())!.height;
  await page.getByRole("button", { name: "Drive display size: 1×", exact: true }).click();
  await picker.getByText("2×", { exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Drive display size: 2×", exact: true }),
  ).toBeVisible();
  expect((await start.boundingBox())!.height).toBeGreaterThan(normal);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("button", { name: "Drive display size: 2×", exact: true }),
  ).toBeVisible();
  await start.click();

  const cockpit = page.getByTestId("drive-cockpit");
  await expect(cockpit).toBeVisible({ timeout: 25000 });
  await expect(page.getByRole("button", { name: /^Drive display size:/ })).toHaveCount(0);
  const stop = cockpit.getByRole("button", { name: "Stop Drive", exact: true });
  await expect(stop).toBeInViewport();
  expect((await stop.boundingBox())!.height).toBeGreaterThanOrEqual(64);

  await page.evaluate(() => {
    const key = "elcamoso.driveDisplaySize.v1";
    localStorage.setItem(key, "1.2");
    window.dispatchEvent(new StorageEvent("storage", { key, newValue: "1.2" }));
  });
  await expect(page.locator("main")).toHaveAttribute("data-drive-display-size", "2");
  await stop.click();
});

test("Settings exposes the same browser-local Drive display size", async ({ page }) => {
  await seedReadySettings(page);
  await page.goto("/settings?workspace=driving", { waitUntil: "domcontentloaded" });
  await expect(page.locator("#app-root")).toHaveAttribute("data-hydrated", "true", {
    timeout: 30000,
  });
  await page
    .getByRole("group", { name: "Drive display size" })
    .getByText("1.5×", { exact: true })
    .click();
  await page.goto("/drive", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("button", { name: "Drive display size: 1.5×", exact: true }),
  ).toBeVisible();
});

test("small presets keep the classic control order and upper presets adapt only when needed", async ({
  page,
}) => {
  await seedReadySettings(page, { profileId: "gt-v8", favourites: ["gt-v8"] });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 850, height: 480 });
  await page.addInitScript(() => localStorage.setItem("elcamoso.driveDisplaySize.v1", "1.2"));
  await page.goto("/drive?cockpit=1", { waitUntil: "domcontentloaded" });
  await expect(page.locator("main")).toHaveAttribute("data-drive-display-size", "1.2", {
    timeout: 30000,
  });
  await expect(page.locator(".drive-display-primary")).toHaveCSS("display", "contents");
  await page.getByRole("button", { name: "Start Drive", exact: true }).click();
  const cockpit = page.getByTestId("drive-cockpit");
  await expect(cockpit).toBeVisible({ timeout: 25000 });
  await expect(cockpit).toHaveCSS("display", "flex");
  await expect(cockpit.locator(".drive-display-primary-stop")).toBeHidden();
  await expect(cockpit.locator(".drive-cockpit__footer [aria-label='Master volume']")).toHaveCSS(
    "order",
    "0",
  );
  // Probe layout rules independently from the session lock (which is tested above).
  const applyFixtureSize = (size: string, band: string) =>
    page.locator("main[data-drive-display-size]").evaluate(
      (root, preset) => {
        root.setAttribute("data-drive-display-size", preset.size);
        root.setAttribute("data-drive-display-band", preset.band);
        (root as HTMLElement).style.setProperty("--drive-display-scale", preset.size);
      },
      { size, band },
    );

  await applyFixtureSize("1", "standard");
  await expect(cockpit).toHaveCSS("display", "flex");
  await expect(cockpit.locator(".drive-display-primary-stop")).toBeHidden();

  await applyFixtureSize("2", "large");
  await expect(cockpit).toHaveCSS("display", "grid");
  await expect(cockpit.getByRole("button", { name: "Stop Drive", exact: true })).toBeInViewport();

  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(cockpit).toHaveCSS("display", "flex");
  await expect(cockpit.locator(".drive-display-primary-stop")).toBeHidden();
});
