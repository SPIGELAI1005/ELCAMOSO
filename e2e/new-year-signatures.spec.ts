import { expect, test } from "@playwright/test";
import { seedReadySettings } from "./helpers";

const variants = [
  {
    id: "time-machine",
    name: "Time Machine",
    theme: "chronograph",
    readout: "Temporal flux",
    edition: "2026 → 2027 · New Year edition",
  },
  {
    id: "zen-drive",
    name: "Zen Drive",
    theme: "quiet-horizon",
    readout: "Atmosphere",
    edition: "2027 · A quiet reset",
  },
] as const;

for (const variant of variants) {
  test(`${variant.name} has an isolated cockpit, legible speed and Stop`, async ({ page }) => {
    await seedReadySettings(page, { profileId: "racing-v10" });
    await page.clock.setFixedTime(new Date("2026-12-31T18:00:00+01:00"));
    await page.emulateMedia({ reducedMotion: "reduce" });
    // Existing dev-only route renders the actual consumer DriveCockpit with simulated motion.
    await page.goto(
      `/debug/cockpit?profile=${variant.id}&theme=${variant.id === "time-machine" ? "warp" : "stage"}&gps=1&tesla=1`,
      {
        waitUntil: "domcontentloaded",
      },
    );
    await expect(page.locator("#app-root")).toHaveAttribute("data-hydrated", "true", {
      timeout: 30000,
    });
    const cockpit = page.getByTestId("drive-cockpit");
    await expect(cockpit.getByTestId("signature-drive-instrument")).toHaveAttribute(
      "data-signature-theme",
      variant.theme,
    );
    await expect(cockpit.getByTestId("signature-drive-subtitle")).toContainText(variant.edition);
    await expect(cockpit.getByTestId("signature-drive-readout")).toContainText(variant.readout);
    await expect(cockpit.locator(".drive-cockpit__speed")).toHaveText("90");
    await expect(cockpit.getByText("GPS estimate", { exact: true })).toBeVisible();
    if (variant.id === "time-machine")
      await expect(cockpit.getByText("8.3 × 10⁻⁸ c", { exact: true })).toBeVisible();
    await expect(cockpit.getByRole("button", { name: "Gear up" })).toHaveCount(0);
    await expect(cockpit.getByRole("button", { name: "Gear down" })).toHaveCount(0);
    await expect(cockpit.getByRole("group", { name: "Master volume" })).toBeVisible();
    const stop = cockpit.getByRole("button", { name: "Stop Drive", exact: true });
    await expect(stop).toBeVisible();
    expect((await stop.boundingBox())!.height).toBeGreaterThanOrEqual(48);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
    ).toBe(true);
    await cockpit.screenshot({
      path: `test-results/${variant.id}-${test.info().project.name}.png`,
    });
  });

  test(`${variant.name} can be auditioned without changing guest Drive selection`, async ({
    page,
  }) => {
    await seedReadySettings(page, { profileId: "racing-v10" });
    await page.goto("/sounds", { waitUntil: "domcontentloaded" });
    await expect(page.locator("#app-root")).toHaveAttribute("data-hydrated", "true", {
      timeout: 30000,
    });
    const preview = page.getByRole("button", { name: `Preview ${variant.name}`, exact: true });
    await preview.click();
    await expect(page.getByTestId("catalog-preview-notice")).toBeVisible();
    await expect(
      page.getByRole("button", { name: new RegExp(`${variant.name}.*Listening`) }),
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
    ).toBe(variant.id);
  });
}

test("other sound profiles keep their original cockpit controls", async ({ page }) => {
  await seedReadySettings(page);
  await page.goto("/debug/cockpit?profile=racing-v10&theme=classic", {
    waitUntil: "domcontentloaded",
  });
  await expect(page.locator("#app-root")).toHaveAttribute("data-hydrated", "true", {
    timeout: 30000,
  });
  const cockpit = page.getByTestId("drive-cockpit");
  await expect(cockpit.getByTestId("signature-drive-instrument")).toHaveCount(0);
  await expect(cockpit.getByRole("button", { name: "Gear up", exact: true })).toBeVisible();
});

for (const variant of variants) {
  test(`${variant.name} actual simulated Drive retains Stop at 2×`, async ({ page }) => {
    await seedReadySettings(page, { profileId: variant.id, demoMotion: true });
    await page.clock.setFixedTime(new Date("2026-09-01T10:00:00Z"));
    await page.addInitScript(() => localStorage.setItem("elcamoso.driveDisplaySize.v1", "2"));
    await page.setViewportSize({ width: 850, height: 480 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/drive?cockpit=1", { waitUntil: "domcontentloaded" });
    await expect(page.locator("#app-root")).toHaveAttribute("data-hydrated", "true", {
      timeout: 30000,
    });
    await expect(page.getByRole("button", { name: variant.name, exact: true })).toBeVisible();
    await expect(page.getByTestId("signature-drive-subtitle")).toBeVisible();
    await page.getByRole("button", { name: "Start Drive", exact: true }).click();
    const cockpit = page.getByTestId("drive-cockpit");
    await expect(cockpit.getByTestId("signature-drive-instrument")).toHaveAttribute(
      "data-signature-theme",
      variant.theme,
      { timeout: 25000 },
    );
    const stop = cockpit.getByRole("button", { name: "Stop Drive", exact: true });
    await expect(stop).toBeInViewport();
    expect((await stop.boundingBox())!.height).toBeGreaterThanOrEqual(64);
    await stop.click();
    await expect(cockpit).toHaveCount(0, { timeout: 20000 });
  });
}

for (const variant of variants) {
  test(`${variant.name} promotional link is truthful and does not auto-play`, async ({ page }) => {
    await seedReadySettings(page, { profileId: "racing-v10" });
    await page.clock.setFixedTime(new Date("2026-12-31T18:00:00+01:00"));
    await page.goto(`/drive?sound=${variant.id}`, { waitUntil: "domcontentloaded" });
    await expect(page.locator("#app-root")).toHaveAttribute("data-hydrated", "true", {
      timeout: 30000,
    });
    await expect(page.getByRole("button", { name: variant.name, exact: true })).toBeVisible();
    await expect(page.getByTestId("signature-drive-subtitle")).toHaveText(variant.edition);
    await expect(page.getByTestId("shared-sound-locked")).toBeVisible();
    await expect(page.getByRole("button", { name: "Start Drive", exact: true })).toBeVisible();
    await expect(page.getByTestId("drive-cockpit")).toHaveCount(0);
  });
}
