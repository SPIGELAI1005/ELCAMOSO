import { expect, test } from "@playwright/test";
import { seedReadySettings } from "./helpers";

test("Drive explains location permissions and can retry once access is enabled", async ({
  page,
}) => {
  await seedReadySettings(page, { demoMotion: false });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    const geolocation = navigator.geolocation;
    const watch = geolocation.watchPosition.bind(geolocation);
    Object.defineProperty(geolocation, "watchPosition", {
      configurable: true,
      value: (
        success: PositionCallback,
        error?: PositionErrorCallback | null,
        options?: PositionOptions,
      ) => {
        if (document.documentElement.hasAttribute("data-test-location-allowed")) {
          return watch(success, error, options);
        }
        queueMicrotask(() =>
          error?.({
            code: 1,
            message: "Location permission denied",
            PERMISSION_DENIED: 1,
            POSITION_UNAVAILABLE: 2,
            TIMEOUT: 3,
          }),
        );
        return 0;
      },
    });
  });
  await page.goto("/drive", { waitUntil: "domcontentloaded" });
  await expect(page.locator("#app-root")).toHaveAttribute("data-hydrated", "true", { timeout: 30000 });
  await page.getByRole("button", { name: "Start Drive", exact: true }).click();

  const retry = page.getByRole("button", { name: "Try GPS again" });
  const guide = page.locator("summary").filter({ hasText: "How to enable GPS" });
  const precise = page.getByText("turn on Precise Location.", { exact: false });
  await expect(retry).toBeVisible({ timeout: 25000 });
  await expect(guide).toBeVisible();
  await expect(precise).toBeHidden();
  await guide.click();
  await expect(precise).toBeVisible();
  await expect(page.getByText("Android (Chrome):", { exact: true })).toBeVisible();
  await guide.click();
  await expect(precise).toBeHidden();

  await page.evaluate(() =>
    document.documentElement.setAttribute("data-test-location-allowed", ""),
  );
  await retry.click();
  await expect(page.getByTestId("drive-cockpit")).toBeVisible({ timeout: 25000 });
  await expect(guide).toBeHidden();
});
