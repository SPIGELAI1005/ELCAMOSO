import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { seedReadySettings, dismissCookieBanner } from "./helpers";

test("local Garage export and legacy replace never transfer account or device state", async ({
  page,
}) => {
  await seedReadySettings(page, {
    volume: 0.31,
    favourites: ["gt-v8"],
    cloudEnabled: true,
    includeDriveHistory: true,
    teslaVehicleVin: "test-private-vin",
  });
  await page.goto("/settings?workspace=advanced", { waitUntil: "domcontentloaded" });
  await dismissCookieBanner(page);
  await expect(page.locator("#app-root")).toHaveAttribute("data-hydrated", "true", {
    timeout: 30000,
  });
  await expect(
    page.getByText("Cloud backup is not available yet.", { exact: false }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Sync now" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Load cloud" })).toHaveCount(0);
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const download = await downloading;
  const data = JSON.parse(await readFile((await download.path())!, "utf8"));
  expect(data.settings.favourites).toContain("gt-v8");
  for (const key of [
    "accountSessionToken",
    "teslaVehicleVin",
    "volume",
    "cloudEnabled",
    "includeDriveHistory",
    "analyticsEnabled",
  ]) {
    expect(data.settings).not.toHaveProperty(key);
  }
  const choosing = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import and replace" }).click();
  await (
    await choosing
  ).setFiles({
    name: "legacy.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        kind: "elcamoso.settings.backup",
        version: 10,
        settings: {
          ...data.settings,
          favourites: ["racing-v10"],
          volume: 1,
          accountSessionToken: "foreign-test-token",
          accountEmail: "foreign@example.invalid",
          analyticsEnabled: true,
          teslaVehicleVin: "foreign-vin",
        },
      }),
    ),
  });
  await expect(page.getByText("Backup imported", { exact: false })).toBeVisible();
  const after = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("elcamoso.settings") || "{}"),
  );
  expect(after.favourites).toEqual(["racing-v10"]);
  expect(after.volume).toBe(0.31);
  expect(after.accountSessionToken).not.toBe("foreign-test-token");
  expect(after.accountEmail).not.toBe("foreign@example.invalid");
  expect(after.analyticsEnabled).toBe(false);
  expect(after.teslaVehicleVin).not.toBe("foreign-vin");
});
