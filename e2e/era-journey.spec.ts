import { expect, test } from "@playwright/test";
import { seedReadySettings } from "./helpers";
const id = "time-machine";
const name = "Time Machine";

test("Canonical Time Machine plays the era journey, Classic stays available and guest preview is bounded", async ({
  page,
}) => {
  await seedReadySettings(page, { profileId: "racing-v10" });
  await page.goto("/sounds", { waitUntil: "domcontentloaded" });
  await expect(page.locator("#app-root")).toHaveAttribute("data-hydrated", "true", {
    timeout: 30000,
  });
  await expect(
    page.getByRole("button", { name: "Preview Time Machine Classic", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: `Preview ${name}`, exact: true }).click();
  await expect(page.getByTestId("catalog-preview-notice")).toBeVisible();
  await expect(page.getByRole("button", { name: /Time Machine.*Listening/ })).toBeVisible({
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

for (const link of ["time-machine", "time-machine-eras"]) {
  test(`shared ${link} opens the canonical new Time Machine without automatically starting sound`, async ({
    page,
  }) => {
    await seedReadySettings(page, { profileId: "racing-v10" });
    await page.goto(`/drive?sound=${link}`, { waitUntil: "domcontentloaded" });
    await expect(page.locator("#app-root")).toHaveAttribute("data-hydrated", "true", {
      timeout: 30000,
    });
    await expect(page.getByRole("button", { name: "Time Machine", exact: true })).toBeVisible();
    await expect(page.getByTestId("signature-drive-subtitle")).toHaveText(
      "Journey Through the Eras",
    );
    await expect(page.getByTestId("shared-sound-locked")).toBeVisible();
    await expect(page.getByTestId("drive-cockpit")).toHaveCount(0);
  });
}

test("Classic retains its own old sound and does not change the selected Drive profile", async ({
  page,
}) => {
  await seedReadySettings(page, { profileId: "racing-v10" });
  await page.goto("/sounds", { waitUntil: "domcontentloaded" });
  await expect(page.locator("#app-root")).toHaveAttribute("data-hydrated", "true", {
    timeout: 30000,
  });
  await page.getByRole("button", { name: "Preview Time Machine Classic", exact: true }).click();
  await expect(page.getByTestId("catalog-preview-notice")).toBeVisible();
  await expect(page.getByRole("button", { name: /Time Machine Classic.*Listening/ })).toBeVisible({
    timeout: 15000,
  });
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("elcamoso.recent-sounds.v1") ?? "[]")[0],
    ),
  ).toBe("time-machine-classic");
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("elcamoso.settings") ?? "{}").profileId,
    ),
  ).toBe("racing-v10");
});
