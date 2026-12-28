import { expect, test } from "@playwright/test";
import { dismissCookieBanner } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("header-sounds-seeded")) return;
    localStorage.setItem(
      "elcamoso.settings",
      JSON.stringify({
        profileId: "racing-v10",
        volume: 0.7,
        demoMotion: false,
        safetyAcknowledged: true,
        onboarded: true,
        driveCount: 1,
        language: "en",
        units: "metric",
        analyticsEnabled: false,
        cloudEnabled: false,
      }),
    );
    localStorage.setItem("elcamoso-cookie-consent-v1", "essential");
    sessionStorage.setItem("header-sounds-seeded", "1");
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test("global Sounds header restores grouped search and free selection while Discover remains", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await dismissCookieBanner(page);
  await expect(page.locator("#app-root")).toHaveAttribute("data-hydrated", "true", {
    timeout: 30000,
  });
  const trigger = page.getByTestId("sounds-menu-trigger").filter({ visible: true });
  const menu = page.locator('details[data-nav-group="sounds-picker"]').filter({ visible: true });
  const search = menu.getByTestId("sounds-search");
  await expect(trigger).toBeVisible();
  await expect(page.getByTestId("sounds-search")).toHaveCount(0);
  await trigger.click();
  await expect(search).toBeVisible();
  const items = menu.getByRole("menuitem");
  expect(await items.count()).toBeGreaterThan(30);
  await search.fill("V8");
  await expect(menu.getByTestId("sound-item-american-muscle-v8")).toBeVisible();
  await expect(menu.getByTestId("sound-item-racing-v10")).toHaveCount(0);
  await expect(menu.getByTestId("sound-item-gt-v8")).toHaveAttribute("data-locked", "true");
  await search.fill("not-a-real-engine");
  await expect(menu.getByTestId("sounds-no-match")).toBeVisible();
  await search.press("Escape");
  await expect(search).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await trigger.click();
  await expect(search).toHaveValue("");
  await search.fill("American Muscle");
  await menu.getByTestId("sound-item-american-muscle-v8").click();
  await expect(page).toHaveURL(/\/drive$/);
  await expect(search).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(() => JSON.parse(localStorage.getItem("elcamoso.settings") ?? "{}").profileId),
    )
    .toBe("american-muscle-v8");
  await trigger.click();
  await expect(search).toBeVisible();
  await menu.getByRole("menuitem", { name: /browse all/i }).click();
  await expect(page).toHaveURL(/\/sounds$/);
  await expect(trigger).toBeVisible();
  await expect(search).toHaveCount(0);
  await trigger.click();
  await search.fill("GT V8");
  await menu.getByTestId("sound-item-gt-v8").click();
  await expect(page).toHaveURL(/\/pricing/);
  await expect
    .poll(() =>
      page.evaluate(() => JSON.parse(localStorage.getItem("elcamoso.settings") ?? "{}").profileId),
    )
    .toBe("american-muscle-v8");
  await expect(trigger).toBeVisible();
});

test("header search fits narrow and tablet-sized displays and remains available away from Drive", async ({
  page,
}) => {
  await page.goto("/garage", { waitUntil: "domcontentloaded" });
  await dismissCookieBanner(page);
  await expect(page.locator("#app-root")).toHaveAttribute("data-hydrated", "true", {
    timeout: 30000,
  });
  for (const [width, height] of [
    [320, 568],
    [390, 800],
    [768, 480],
    [1024, 480],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width, height });
    const trigger = page.getByTestId("sounds-menu-trigger").filter({ visible: true });
    const menu = page.locator('details[data-nav-group="sounds-picker"]').filter({ visible: true });
    const search = menu.getByTestId("sounds-search");
    await expect(trigger).toBeVisible();
    const button = await trigger.boundingBox();
    const account = await page.getByTestId("nav-account").filter({ visible: true }).boundingBox();
    expect(button!.x + button!.width).toBeLessThanOrEqual(account!.x + 1);
    expect(button!.height).toBeGreaterThanOrEqual(48);
    await trigger.click();
    await expect(search).toBeVisible();
    const popup = await menu.getByRole("menu").boundingBox();
    expect(popup!.x).toBeGreaterThanOrEqual(0);
    expect(popup!.x + popup!.width).toBeLessThanOrEqual(width + 1);
    expect(popup!.y + popup!.height).toBeLessThanOrEqual(height + 1);
    // A pointer outside the floating menu closes it even without navigating.
    await page.mouse.click(2, height - 10);
    await expect(search).toHaveCount(0);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});
