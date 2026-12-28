import { expect, test } from "@playwright/test";
import { dismissCookieBanner } from "./helpers";
import { memorySummary, memoryTrace } from "../src/lib/journey/memory-fixtures";

test("private journey memories combine records, filter and persist without changing the song", async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("memory-test-seeded")) return;
    localStorage.setItem(
      "elcamoso.settings",
      JSON.stringify({
        profileId: "racing-v10",
        onboarded: true,
        safetyAcknowledged: true,
        language: "en",
        driveCount: 1,
        analyticsEnabled: false,
        cloudEnabled: false,
      }),
    );
    localStorage.setItem("elcamoso-cookie-consent-v1", "essential");
    sessionStorage.setItem("memory-test-seeded", "1");
  });
  await page.goto("/journeys", { waitUntil: "domcontentloaded" });
  await dismissCookieBanner(page);
  await expect(page.getByText("Your first memory starts with a drive.")).toBeVisible({
    timeout: 30000,
  });

  const base = Date.UTC(2026, 11, 24, 10);
  await page.evaluate(
    async ({ summaries, traces }) => {
      async function put(dbName: string, storeName: string, rows: object[]) {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open(dbName, 1);
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        await new Promise<void>((resolve, reject) => {
          const transaction = db.transaction(storeName, "readwrite");
          rows.forEach((row) => transaction.objectStore(storeName).put(row));
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
        });
        db.close();
      }
      await put("elcamoso-journeys", "journeys", summaries);
      await put("elcamoso-journey-traces", "traces", traces);
      localStorage.setItem(
        "elcamoso.journey-memories.v1",
        JSON.stringify([["orphan", { title: "Old private name", favorite: true }]]),
      );
    },
    {
      summaries: [
        memorySummary("memory-combined", base + 300000000, true),
        memorySummary("summary-only", base - 86400000),
      ],
      traces: [
        memoryTrace("memory-combined", base),
        memoryTrace("recovered-only", base + 86400000, "incomplete"),
        memoryTrace("still-recording", base, "recording"),
      ],
    },
  );

  await page.reload({ waitUntil: "domcontentloaded" });
  const cards = page.getByTestId("memory-card");
  await expect(cards).toHaveCount(3, { timeout: 30000 });
  await expect(cards.first()).toContainText("Recovered recording");
  const combined = cards.filter({ hasText: "Synthetic Drive Song" });
  await expect(combined).toHaveCount(1);
  await expect(combined).toContainText("December 24, 2026");
  await combined.getByRole("button", { name: "Name memory" }).click();
  await combined.getByRole("textbox", { name: "Memory name" }).fill("Family Christmas");
  await combined.getByRole("button", { name: "Save", exact: true }).click();
  await combined.getByRole("button", { name: "Add to favorites" }).click();
  await expect(combined.getByRole("heading")).toHaveText("Family Christmas");
  await expect(combined).toContainText("Synthetic Drive Song");
  await page.getByRole("button", { name: "Favorites", exact: true }).click();
  await expect(cards).toHaveCount(1);
  await page.getByRole("textbox", { name: "Search memories" }).fill("not present");
  await expect(page.getByText("No memories match this view.")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(cards).toHaveCount(3);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(combined.getByRole("heading")).toHaveText("Family Christmas", { timeout: 30000 });
  await expect(combined.getByRole("button", { name: "Remove from favorites" })).toBeVisible();
  const saved = await page.evaluate(() => localStorage.getItem("elcamoso.journey-memories.v1"));
  expect(saved).toContain("Family Christmas");
  expect(saved).not.toContain("orphan");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await combined.getByRole("link", { name: "Open memory" }).click();
  await expect(page).toHaveURL(/\/journeys\/memory-combined$/);
  await expect(page.getByText("Replay drive", { exact: true })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Song title" })).toHaveValue(
    "Synthetic Drive Song",
  );
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page).toHaveURL(/\/journeys$/);
  await expect(cards).toHaveCount(2);
  expect(
    await page.evaluate(() => localStorage.getItem("elcamoso.journey-memories.v1")),
  ).toBeNull();
});
