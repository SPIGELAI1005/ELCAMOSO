import { expect, test } from "@playwright/test";
import { seedReadySettings, gotoPath } from "./helpers";

async function firstRun(page: Parameters<typeof seedReadySettings>[0]) {
  await seedReadySettings(page, {
    safetyAcknowledged: false,
    onboarded: false,
    onboardingStep: 0,
    driveCount: 0,
    demoMotion: true,
    profileId: "racing-v10",
  });
  await page.addInitScript(() => {
    const mark = (key: string) => document.documentElement.setAttribute(key, "true");
    const geo = navigator.geolocation;
    const watch = geo.watchPosition.bind(geo);
    Object.defineProperty(geo, "watchPosition", {
      configurable: true,
      value: (...args: Parameters<Geolocation["watchPosition"]>) => {
        mark("data-watch-called");
        return watch(...args);
      },
    });
    Object.defineProperty(geo, "getCurrentPosition", {
      configurable: true,
      value: (success: PositionCallback, error: PositionErrorCallback) => {
        mark("data-gps-called");
        if (document.documentElement.hasAttribute("data-allow-gps"))
          success({ coords: { accuracy: 12, latitude: 48, longitude: 11 } } as GeolocationPosition);
        else error({ code: 1, message: "Denied" } as GeolocationPositionError);
      },
    });
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.src.includes("/demos/feel-a-machine.m4a")) {
        mark("data-sample-played");
        queueMicrotask(() => this.dispatchEvent(new Event("playing")));
        return Promise.resolve();
      }
      return play.call(this);
    };
    const pause = HTMLMediaElement.prototype.pause;
    HTMLMediaElement.prototype.pause = function () {
      if (this.src.includes("/demos/feel-a-machine.m4a")) mark("data-sample-stopped");
      return pause.call(this);
    };
  });
}

test("first landing start offers a parked phone setup, accurate GPS recovery and real motion", async ({
  page,
}) => {
  await firstRun(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator("#app-root")).toHaveAttribute("data-hydrated", "true", {
    timeout: 30000,
  });
  await page.getByRole("button", { name: "Start Drive", exact: true }).click();
  const quick = page.getByTestId("quick-start");
  await expect(quick).toBeVisible();
  await expect(page.locator("html")).not.toHaveAttribute("data-gps-called", "true");
  await quick.getByRole("button", { name: /Other EV/ }).click();
  await expect(quick.getByText(/select Bluetooth media/)).toBeVisible();
  await quick.getByRole("button", { name: "Play sample" }).click();
  await expect(quick.getByTestId("quick-start-audio-status")).toContainText("Sample playing");
  await quick.getByRole("button", { name: "Check GPS" }).click();
  await expect(quick.getByTestId("quick-start-gps-status")).toContainText("permission denied");
  await quick.getByText("How to enable GPS", { exact: true }).click();
  await expect(quick.getByText("iPhone (Safari):", { exact: true })).toBeVisible();
  await expect(quick.getByRole("button", { name: "Start with real motion" })).toBeDisabled();
  await page.evaluate(() => document.documentElement.setAttribute("data-allow-gps", ""));
  await quick.getByRole("button", { name: "Check GPS" }).click();
  await expect(quick.getByTestId("quick-start-gps-status")).toContainText("Location fix received");
  await quick.getByRole("checkbox", { name: /I’m parked/ }).check();
  await quick.getByRole("button", { name: "Start Drive", exact: true }).click();
  await expect(page.getByTestId("drive-cockpit")).toBeVisible({ timeout: 25000 });
  await expect(page.locator("html")).toHaveAttribute("data-watch-called", "true");
  await expect(page.locator("html")).toHaveAttribute("data-sample-stopped", "true");
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("elcamoso.settings") ?? "{}").demoMotion,
    ),
  ).toBe(false);
  await expect(quick).toHaveCount(0);
});

test("audition on legacy onboarding does not request sensors or start a Drive", async ({
  page,
}) => {
  await firstRun(page);
  await gotoPath(page, "/onboarding");
  const quick = page.getByTestId("quick-start");
  await expect(quick).toBeVisible();
  await quick.getByRole("button", { name: /Listen without GPS/ }).click();
  await expect(quick.getByTestId("quick-start-audio-status")).toContainText("Sample playing");
  await expect(page.locator("html")).toHaveAttribute("data-sample-played", "true");
  await expect(page.locator("html")).not.toHaveAttribute("data-gps-called", "true");
  await expect(page.locator("html")).not.toHaveAttribute("data-watch-called", "true");
  await quick.getByRole("button", { name: "Back to Drive" }).click();
  await expect(quick).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("data-sample-stopped", "true");
  const settings = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("elcamoso.settings") ?? "{}"),
  );
  expect(settings.driveCount).toBe(0);
  expect(settings.safetyAcknowledged).toBe(false);
  await expect(page.getByRole("button", { name: "Start Drive", exact: true })).toBeVisible();
});

test("returning driver keeps original selected experience and can reopen setup", async ({
  page,
}) => {
  await seedReadySettings(page, { profileId: "racing-v10" });
  await gotoPath(page, "/drive");
  await expect(page.getByTestId("quick-start")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Start Drive", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Racing V10", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Getting started guide" }).click();
  const quick = page.getByTestId("quick-start");
  await quick.getByRole("button", { name: /Tesla browser/ }).click();
  await expect(quick.getByText(/Tesla browser and keep it visible/)).toBeVisible();
  await expect(quick.getByRole("button", { name: "Check motion" })).toBeVisible();
  await page.evaluate(() => {
    // Synthetic permission-free sensor event: no physical motion required.
    if (!("DeviceMotionEvent" in window))
      Object.defineProperty(window, "DeviceMotionEvent", { value: Event, configurable: true });
    const ctor = window.DeviceMotionEvent as typeof DeviceMotionEvent & {
      requestPermission?: () => Promise<string>;
    };
    if (ctor.requestPermission)
      Object.defineProperty(ctor, "requestPermission", {
        value: () => Promise.resolve("granted"),
        configurable: true,
      });
  });
  await quick.getByRole("button", { name: "Check motion" }).click();
  await page.evaluate(() => {
    const event = new Event("devicemotion");
    Object.defineProperty(event, "accelerationIncludingGravity", {
      value: { x: 0, y: 0, z: 9.81 },
    });
    window.dispatchEvent(event);
  });
  await expect(quick.getByTestId("quick-start-motion-status")).toContainText(
    "Motion sensor readings received",
  );
  await quick.getByRole("button", { name: "Back to Drive" }).click();
  await expect(page.getByRole("button", { name: "Racing V10", exact: true })).toBeVisible();
});

test("GPS failure during a returning driver's start opens Quick Start recovery", async ({
  page,
}) => {
  await seedReadySettings(page, { demoMotion: false, profileId: "racing-v10" });
  await page.addInitScript(() => {
    Object.defineProperty(navigator.geolocation, "watchPosition", {
      configurable: true,
      value: (_success: PositionCallback, error: PositionErrorCallback) => {
        queueMicrotask(() => error({ code: 1, message: "Denied" } as GeolocationPositionError));
        return 0;
      },
    });
  });
  await gotoPath(page, "/drive");
  await page.getByRole("button", { name: "Start Drive", exact: true }).click();
  await expect(page.getByRole("button", { name: "Try GPS again" })).toBeVisible({ timeout: 25000 });
  await page.getByRole("button", { name: "Connection setup" }).click();
  const quick = page.getByTestId("quick-start");
  await expect(quick).toBeVisible();
  await expect(quick.getByRole("button", { name: /Other EV/ })).toBeVisible();
  await quick.getByRole("button", { name: "Back to Drive" }).click();
  await expect(page.getByRole("button", { name: "Start Drive", exact: true })).toBeVisible();
});

test("returning landing Start Drive retains the selected sound", async ({ page }) => {
  await seedReadySettings(page, { profileId: "dracula-carriage", volume: 0.35 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator("#app-root")).toHaveAttribute("data-hydrated", "true", {
    timeout: 30000,
  });
  await page.getByRole("button", { name: "Start Drive", exact: true }).click();
  await expect(page.getByTestId("drive-cockpit")).toBeVisible({ timeout: 25000 });
  await expect(page.getByTestId("quick-start")).toHaveCount(0);
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("elcamoso.settings") ?? "{}").profileId,
    ),
  ).toBe("dracula-carriage");
});
