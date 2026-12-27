import { test, expect } from "@playwright/test";
import { expectAppHealthy, gotoPath, seedReadySettings } from "./helpers";

test.describe("Landing /", () => {
  test.beforeEach(async ({ page }) => {
    await seedReadySettings(page);
    await gotoPath(page, "/");
  });

  test("renders brand, tagline, and Start Drive", async ({ page }) => {
    await expectAppHealthy(page);
    await expect(
      page.getByRole("heading", { name: /Your EV\.\s*Your Sound\.\s*More Emotion\./i }),
    ).toBeVisible();
    await expect(
      page.locator("#site-footer").getByRole("img", { name: "ELCAMOSO", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(/sound experiences.*powerful engines.*music.*immersive worlds/i),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Start Drive", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: /explore experiences/i })).toBeVisible();
  });

  test("reduced motion loads only the first hero format and no next slide", async ({ page }) => {
    const hero = page.locator("img.hero-sound-frame").first();
    await expect(hero).toBeVisible();
    await expect
      .poll(() =>
        hero.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0),
      )
      .toBe(true);
    await expect(
      page.locator('link[rel="preload"][as="image"][href$="rocket-car.webp"]'),
    ).toHaveCount(0);
    const requested = await page.evaluate(() =>
      performance.getEntriesByType("resource").map((entry) => new URL(entry.name).pathname),
    );
    expect(
      requested.filter((path) => path.includes("/hero/opt/") && path.includes("rocket-car")),
    ).toHaveLength(1);
    expect(
      requested.some((path) => path.includes("/hero/opt/") && path.includes("american-muscle-v8")),
    ).toBe(false);
  });

  test("keeps the hero concise and moves the product line to Experiences", async ({ page }) => {
    const hero = page.locator("section").first();
    await expect(hero.getByText(/Turn motion into sound/i)).toHaveCount(0);

    const experiences = page
      .getByRole("heading", { name: /Choose your experience/i })
      .locator("..");
    await expect(experiences).toContainText(
      "Machine. Music. Another world. The run. Turn motion into sound.",
    );
  });

  test("uses touch-sized header controls", async ({ page }) => {
    const menu = page.getByTestId("nav-menu");
    const target = (await menu.isVisible())
      ? menu
      : page.getByRole("navigation", { name: "Primary" }).getByRole("link").first();
    await expect(target).toBeVisible();
    const box = await target.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(48);
    expect(box?.height).toBeGreaterThanOrEqual(48);
  });

  test("Start Drive navigates to /drive", async ({ page }) => {
    await page.getByRole("button", { name: "Start Drive", exact: true }).click();
    await expect(page).toHaveURL(/\/drive/);
    await expectAppHealthy(page);
  });

  test("Explore Experiences opens the experience family page", async ({ page }) => {
    await page.getByRole("link", { name: /explore experiences/i }).click();
    await expect(page).toHaveURL(/\/explore/);
    await expect(page.getByRole("heading", { name: /Choose what motion becomes/i })).toBeVisible();
  });

  test("experience families are present", async ({ page }) => {
    await page.getByRole("heading", { name: /Choose your experience/i }).scrollIntoViewIfNeeded();
    await expect(page.getByRole("link", { name: /Engine Feel a machine/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /RUMOSO Run the music/i })).toBeVisible();
    await page.getByRole("link", { name: /Engine Feel a machine/i }).click();
    await expect(page).toHaveURL(/\/sounds/);
  });

  test("footer legal links are present", async ({ page }) => {
    const footer = page.locator("#site-footer");
    await footer.scrollIntoViewIfNeeded();
    await expect(footer.getByRole("link", { name: "Impressum" })).toBeVisible();
    await expect(footer.getByRole("link", { name: "Privacy" })).toBeVisible();
    await expect(footer.getByRole("link", { name: "Cookies" })).toBeVisible();
    await expect(footer.getByRole("link", { name: "Terms", exact: true })).toBeVisible();
    await expect(footer.getByRole("link", { name: "Accessibility" })).toBeVisible();
  });
});
