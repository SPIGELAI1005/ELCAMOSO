import { expect, test } from "@playwright/test";
import { seedReadySettings } from "./helpers";

test("the Smiles summary close button belongs to the card header", async ({ page }) => {
  await seedReadySettings(page);
  await page.addInitScript(() => {
    window.localStorage.setItem(
      "elcamoso.pendingDrive.v1",
      JSON.stringify({
        id: "smiles-modal-preview",
        createdAt: Date.now() - 600000,
        durationMs: 600000,
        distanceM: 9800,
        profileId: "santa-sleigh",
        experienceKind: "engine",
        experienceName: "Santa V8 Sleigh",
        symphonyPackId: null,
        seed: 1,
        energyTimeline: [],
        semanticEvents: [],
        gearChanges: [],
        energyPeaks: [],
        cruisePeriods: [],
        regenPeriods: [],
        arrangementTimeline: [],
        dna: {
          energy: 0.5,
          flow: 0.6,
          rhythm: 0.6,
          variation: 0.5,
          regen: 0.1,
          archetype: "Open Pulse",
        },
        song: null,
        reel: null,
        shareId: null,
      }),
    );
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/drive", { waitUntil: "domcontentloaded" });
  const modal = page.getByRole("dialog", { name: "Smiles per Mile", exact: true });
  const frame = modal.getByTestId("smiles-card").locator("[data-theme]");
  const close = frame.getByRole("button", { name: "Close Smiles per Mile" });
  await expect(close).toBeVisible({ timeout: 30000 });
  await expect(modal.getByRole("button", { name: /^close/i })).toHaveCount(1);
  const control = await close.boundingBox();
  const card = await frame.boundingBox();
  expect(control).not.toBeNull();
  expect(card).not.toBeNull();
  expect(control!.width).toBeGreaterThanOrEqual(44);
  expect(control!.height).toBeGreaterThanOrEqual(44);
  expect(control!.y - card!.y).toBeGreaterThanOrEqual(0);
  expect(control!.y - card!.y).toBeLessThan(28);
  expect(card!.x + card!.width - control!.x - control!.width).toBeLessThan(28);
  await close.click();
  await expect(modal).toBeHidden();
});
