import { test, expect } from "@playwright/test";
import { dismissCookieBanner, seedReadySettings } from "./helpers";

test.beforeEach(async ({ page }) => {
  await seedReadySettings(page, { profileId: "racing-v10" });
  await page.goto("/sounds", { waitUntil: "domcontentloaded" });
  await dismissCookieBanner(page);
  await expect(page.locator("#app-root")).toHaveAttribute("data-hydrated", "true", {
    timeout: 30000,
  });
});

test("locked catalog audition plays the requested profile without changing Drive selection", async ({
  page,
}) => {
  const premium = page.getByRole("button", { name: "Preview GT V8", exact: true });
  await premium.click();
  await expect(page.getByTestId("catalog-preview-notice")).toBeVisible();
  await expect(page.getByRole("button", { name: /GT V8.*Listening/ })).toBeVisible({
    timeout: 15000,
  });
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("elcamoso.settings") ?? "{}").profileId,
    ),
  ).toBe("racing-v10");
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("elcamoso.recent-sounds.v1") ?? "[]")[0],
    ),
  ).toBe("gt-v8");
  await expect(page.getByRole("button", { name: "Stop", exact: true }).first()).toBeVisible();
  // Timer belongs to the session, not a component; expiry restores the real Drive choice.
  await expect(page.getByTestId("catalog-preview-notice")).toHaveCount(0, { timeout: 25000 });
  await expect(page.getByRole("button", { name: /Racing V10.*Selected/ })).toBeVisible();
  await premium.click();
  await expect(page.getByRole("button", { name: /GT V8.*Listening/ })).toBeVisible({
    timeout: 15000,
  });
  await page.getByRole("link", { name: "Start Drive", exact: true }).click();
  await expect(page).toHaveURL(/\/drive/);
  await expect(page.getByRole("button", { name: "Racing V10", exact: true })).toBeVisible();
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("elcamoso.settings") ?? "{}").profileId,
    ),
  ).toBe("racing-v10");
});
