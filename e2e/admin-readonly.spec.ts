import { test, expect } from "@playwright/test";

test("admin route and reporting APIs do not expose data to signed-out visitors", async ({
  page,
  request,
}) => {
  for (const path of ["/api/admin/analytics?days=30", "/api/admin/users", "/api/admin/feedback"]) {
    const response = await request.get(path);
    expect(response.status()).toBe(401);
    expect(response.headers()["cache-control"]).toContain("no-store");
    const body = await response.json();
    expect(Object.keys(body)).toEqual(["error"]);
  }
  await page.goto("/admin", { waitUntil: "domcontentloaded" });
  await expect(page.getByTestId("admin-denied")).toBeVisible({ timeout: 30000 });
  await expect(page.getByTestId("admin-dashboard")).toHaveCount(0);
});
