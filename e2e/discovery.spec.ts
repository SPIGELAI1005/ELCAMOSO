import { test, expect } from "@playwright/test";
import { dismissCookieBanner, seedReadySettings } from "./helpers";

async function open(page: import("@playwright/test").Page, path: string) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(path, { waitUntil: "domcontentloaded" });
  await dismissCookieBanner(page);
  await expect(page.locator("#app-root")).toHaveAttribute("data-hydrated", "true", {
    timeout: 30000,
  });
}

test.beforeEach(async ({ page }) => {
  await seedReadySettings(page, { favourites: ["gt-v8", "caravan-carriage"] });
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("discovery-seeded")) {
      localStorage.setItem(
        "elcamoso.recent-sounds.v1",
        JSON.stringify(["gt-v8", "unknown", "caravan-carriage"]),
      );
      sessionStorage.setItem("discovery-seeded", "1");
    }
  });
});

test("primary navigation leads to Discover and Garage without losing advanced paths", async ({
  page,
}) => {
  await open(page, "/");
  const primary = page.getByRole("navigation", { name: "Primary" }).filter({ visible: true });
  await expect(primary.getByRole("link", { name: "Discover", exact: true })).toBeVisible();
  await primary.getByRole("link", { name: "Discover", exact: true }).click();
  await expect(page).toHaveURL(/\/sounds/);
  await expect(page.getByRole("link", { name: "Explore experiences", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open Studio", exact: true }).first()).toBeVisible();
  await primary.getByRole("link", { name: "My Garage", exact: true }).click();
  await expect(page).toHaveURL(/\/garage/);
  await expect(page.getByRole("heading", { name: "My Garage", exact: true })).toBeVisible();
  await primary.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page).toHaveURL(/\/settings/);
});

test("favorites, search and recent collections are filtered and history can be cleared", async ({
  page,
}) => {
  await open(page, "/sounds");
  const collections = page.getByRole("group", { name: "Sound collections" });
  await collections.getByRole("button", { name: "Favorites", exact: true }).click();
  await expect(page.getByRole("button", { name: "Unstar GT V8", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Preview Caravan Carriage/i })).toHaveCount(0);
  await page.getByRole("textbox", { name: "Search sounds" }).fill("not-a-real-sound");
  await expect(page.getByText("No sounds match this filter.")).toBeVisible();
  await page.getByRole("textbox", { name: "Search sounds" }).fill("");
  await collections.getByRole("button", { name: "Recently played", exact: true }).click();
  await expect(page.getByRole("button", { name: "Preview GT V8", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Preview Caravan Carriage/i })).toHaveCount(0);
  await page.getByRole("button", { name: "Clear listening history on this device" }).click();
  await expect(page.getByText("Play a sound and it will appear here.")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("elcamoso.recent-sounds.v1"))).toBeNull();
  await collections.getByRole("button", { name: "All sounds", exact: true }).click();
  await page.getByRole("button", { name: "Preview Racing V10", exact: true }).click();
  await expect
    .poll(
      () =>
        page.evaluate(() => JSON.parse(localStorage.getItem("elcamoso.recent-sounds.v1") ?? "[]")),
      { timeout: 30000 },
    )
    .toEqual(["racing-v10"]);
  await collections.getByRole("button", { name: "Recently played", exact: true }).click();
  await expect(page.getByRole("button", { name: "Preview Racing V10", exact: true })).toBeVisible();
});

test("Garage exposes existing personalization tools and Journey Memories", async ({ page }) => {
  await open(page, "/garage");
  await page.getByRole("tab", { name: "Experiences" }).click();
  await expect(page.getByRole("link", { name: "Create in Studio", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "My cabin setups", exact: true }).click();
  await expect(page).toHaveURL(/\/settings\?workspace=sound#cabin-setups-title$/);
  await expect(page.getByTestId("cabin-setups")).toBeVisible();
  await open(page, "/garage");
  await page.getByRole("tab", { name: "Journeys" }).click();
  await page.getByRole("link", { name: "Open Journey Memories", exact: true }).click();
  await expect(page).toHaveURL(/\/journeys$/);
  await expect(page.getByRole("heading", { name: "Every drive leaves a rhythm." })).toBeVisible();
});
