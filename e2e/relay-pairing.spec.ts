import { test, expect } from "@playwright/test";
import { dismissCookieBanner, seedReadySettings } from "./helpers";

test("realtime manual pairing accepts 12 hexadecimal characters, not the legacy six digits", async ({
  page,
}) => {
  await seedReadySettings(page, { demoMotion: false });
  await page.goto("/pair", { waitUntil: "domcontentloaded" });
  await dismissCookieBanner(page);
  await expect(page.locator("#app-root")).toHaveAttribute("data-hydrated", "true", {
    timeout: 30000,
  });
  const input = page.getByRole("textbox", { name: "Code" });
  const connect = page.getByRole("button", { name: "Connect", exact: true });
  await input.fill("123456");
  await expect(connect).toBeDisabled();
  await input.fill("ab1234cd5678");
  await expect(input).toHaveValue("AB12 34CD 5678");
  await expect(connect).toBeEnabled();
});

test("unanswered QR pairing offers retry rather than falsely reporting expiry", async ({
  page,
}) => {
  await seedReadySettings(page, { demoMotion: false });
  // Synthetic QR; never connect real car or phone sensors.
  const token = "a".repeat(32);
  await page.addInitScript(() =>
    sessionStorage.setItem(
      "elcamoso.relay.cred",
      JSON.stringify({
        sessionId: "old-car",
        joinSecret: "b".repeat(32),
        expiresAt: Date.now() + 3600000,
        pairToken: "d".repeat(32),
      }),
    ),
  );
  await page.goto("/pair/" + token, { waitUntil: "domcontentloaded" });
  await dismissCookieBanner(page);
  await expect(page.locator("#app-root")).toHaveAttribute("data-hydrated", "true", {
    timeout: 30000,
  });
  await expect(page.getByRole("heading", { name: "No car response yet" })).toBeVisible({
    timeout: 20000,
  });
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  expect(page.url()).toContain("/pair/" + token);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "No car response yet" })).toBeVisible({
    timeout: 20000,
  });
});
