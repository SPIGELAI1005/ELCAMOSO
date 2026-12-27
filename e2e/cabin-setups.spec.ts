import { test, expect } from "@playwright/test";
import { dismissCookieBanner } from "./helpers";

test("parked cabin setups are explicit, device-local and persist across reload", async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("cabin-test-seeded")) return;
    localStorage.setItem(
      "elcamoso.settings",
      JSON.stringify({
        profileId: "racing-v10",
        volume: 0.42,
        cabinEq: { low: 2, mid: -1, high: 0 },
        onboarded: true,
        safetyAcknowledged: true,
        language: "en",
        driveCount: 1,
        analyticsEnabled: false,
        cloudEnabled: false,
      }),
    );
    localStorage.setItem("elcamoso-cookie-consent-v1", "essential");
    sessionStorage.setItem("cabin-test-seeded", "1");
  });
  await page.goto("/settings?workspace=sound", { waitUntil: "domcontentloaded" });
  await dismissCookieBanner(page);
  await expect(page.locator("#app-root")).toHaveAttribute("data-hydrated", "true", {
    timeout: 30000,
  });
  const daily = page.getByTestId("cabin-setup-daily");
  await daily.getByRole("button", { name: "Save current" }).click();
  await expect(daily).toContainText("42%");
  const volume = page.getByRole("slider", { name: "Sound Volume" });
  await volume.fill("18");
  await page.getByRole("slider", { name: "Cabin EQ Low" }).fill("-4");
  await expect(volume).toHaveValue("18");
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator("#app-root")).toHaveAttribute("data-hydrated", "true", {
    timeout: 30000,
  });
  await expect(volume).toHaveValue("18");
  await daily.getByRole("button", { name: "Apply" }).click();
  await expect(volume).toHaveValue("42");
  await expect(page.getByRole("slider", { name: "Cabin EQ Low" })).toHaveValue("2");
  await volume.fill("31");
  await daily.getByRole("button", { name: "Replace with current" }).click();
  await expect(daily).toContainText("31%");
  await daily.getByRole("button", { name: "Remove" }).click();
  await expect(daily).toContainText("Not saved");
  expect(await page.evaluate(() => localStorage.getItem("elcamoso.cabin-setups.v1"))).toBeNull();
});
