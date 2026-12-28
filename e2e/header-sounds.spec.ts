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

test("Sounds remains exactly centered without overlapping header controls on narrow and wide displays", async ({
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
    [1152, 600],
    [1280, 800],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height });
    const trigger = page.getByTestId("sounds-menu-trigger").filter({ visible: true });
    const menu = page.locator('details[data-nav-group="sounds-picker"]').filter({ visible: true });
    const search = menu.getByTestId("sounds-search");
    await expect(trigger).toBeVisible();
    const button = await trigger.boundingBox();
    const account = await page.getByTestId("nav-account").filter({ visible: true }).boundingBox();
    expect(button!.x + button!.width).toBeLessThanOrEqual(account!.x + 1);
    expect(Math.abs(button!.x + button!.width / 2 - width / 2)).toBeLessThanOrEqual(1);
    expect(button!.height).toBeGreaterThanOrEqual(48);
    const controls = await page
      .locator("header")
      .first()
      .locator("a, summary, button")
      .filter({ visible: true })
      .all();
    for (const control of controls) {
      if ((await control.getAttribute("data-testid")) === "sounds-menu-trigger") continue;
      const box = await control.boundingBox();
      if (!box || box.width === 0 || box.height === 0) continue;
      // The centered selector must not touch the brand, nav destinations or account.
      expect(box.x + box.width <= button!.x + 1 || box.x >= button!.x + button!.width - 1).toBe(
        true,
      );
    }
    await trigger.click();
    await expect(search).toBeVisible();
    const popup = await menu.getByRole("menu").boundingBox();
    expect(popup!.x).toBeGreaterThanOrEqual(0);
    expect(popup!.x + popup!.width).toBeLessThanOrEqual(width + 1);
    expect(Math.abs(popup!.x + popup!.width / 2 - width / 2)).toBeLessThanOrEqual(1);
    expect(popup!.y + popup!.height).toBeLessThanOrEqual(height + 1);
    // A pointer outside the floating menu closes it even without navigating.
    await page.mouse.click(2, height - 10);
    await expect(search).toHaveCount(0);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test("desktop center stays fixed with German and Romanian header labels", async ({ page }) => {
  await page.goto("/garage", { waitUntil: "domcontentloaded" });
  await expect(page.locator("#app-root")).toHaveAttribute("data-hydrated", "true", {
    timeout: 30000,
  });
  for (const [language, label] of [
    ["de", "Klange"],
    ["ro", "Sunete"],
  ] as const) {
    await page.evaluate((language) => {
      const current = JSON.parse(localStorage.getItem("elcamoso.settings") ?? "{}");
      localStorage.setItem("elcamoso.settings", JSON.stringify({ ...current, language }));
    }, language);
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator("#app-root")).toHaveAttribute("data-hydrated", "true", {
      timeout: 30000,
    });
    for (const width of [1024, 1280]) {
      await page.setViewportSize({ width, height: 600 });
      const trigger = page.getByTestId("sounds-menu-trigger").filter({ visible: true });
      await expect(trigger).toHaveAttribute("aria-label", label);
      const button = (await trigger.boundingBox())!;
      expect(Math.abs(button.x + button.width / 2 - width / 2)).toBeLessThanOrEqual(1);
      const primary = page.getByRole("navigation", { name: "Primary" });
      for (const control of await primary
        .locator("a, summary, button")
        .filter({ visible: true })
        .all()) {
        if ((await control.getAttribute("data-testid")) === "sounds-menu-trigger") continue;
        const box = await control.boundingBox();
        if (box && box.width && box.height) {
          expect(box.x + box.width <= button.x + 1 || box.x >= button.x + button.width - 1).toBe(
            true,
          );
        }
      }
    }
  }
});
