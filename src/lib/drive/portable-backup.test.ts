import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  mergeBackup,
  parseBackup,
  portableSettings,
  replacePortableSettings,
  sanitizeSettings,
} from "./settings";

const current = sanitizeSettings({
  ...DEFAULT_SETTINGS,
  accountUserId: "current-user",
  accountSessionToken: "current-token",
  accountEmail: "current@example.invalid",
  teslaLinkId: "current-link",
  teslaVehicleVin: "current-vin",
  teslaFleetTelemetry: false,
  analyticsEnabled: false,
  cloudEnabled: false,
  includeDriveHistory: false,
  safetyAcknowledged: false,
  dynamicDriveTrialActivated: false,
  volume: 0.21,
  outputBoostDb: 0,
  driveCount: 2,
}).settings;
const incoming = sanitizeSettings({
  ...DEFAULT_SETTINGS,
  accountUserId: "foreign-user",
  accountSessionToken: "foreign-token",
  accountEmail: "foreign@example.invalid",
  teslaLinkId: "foreign-link",
  teslaVehicleVin: "foreign-vin",
  teslaFleetTelemetry: true,
  analyticsEnabled: true,
  cloudEnabled: true,
  includeDriveHistory: true,
  safetyAcknowledged: true,
  dynamicDriveTrialActivated: true,
  volume: 0.99,
  outputBoostDb: 6,
  driveCount: 999,
  profileId: "gt-v8",
  favourites: ["gt-v8"],
  language: "de",
}).settings;

describe("portable Garage backups", () => {
  it("exports only allowed preferences, never live session, vehicle or consent fields", () => {
    const portable = portableSettings(incoming);
    expect(portable.favourites).toEqual(["gt-v8"]);
    expect(portable.profileId).toBe("gt-v8");
    expect(JSON.stringify(portable)).not.toContain("foreign-");
    for (const key of [
      "accountSessionToken",
      "accountEmail",
      "accountUserId",
      "teslaLinkId",
      "teslaVehicleVin",
      "teslaFleetTelemetry",
      "analyticsEnabled",
      "cloudEnabled",
      "includeDriveHistory",
      "safetyAcknowledged",
      "dynamicDriveTrialActivated",
      "volume",
      "outputBoostDb",
      "cabinEq",
      "driveCount",
      "lastDriveAt",
      "calibratedAt",
    ]) {
      expect(portable).not.toHaveProperty(key);
    }
  });

  it.each(["replace", "merge"] as const)(
    "does not restore account, consent or device state from a legacy file (%s)",
    (mode) => {
      const legacy = parseBackup(
        JSON.stringify({ kind: "elcamoso.settings.backup", version: 10, settings: incoming }),
      ).settings;
      const result =
        mode === "replace"
          ? replacePortableSettings(current, legacy)
          : mergeBackup(current, legacy).settings;
      for (const key of [
        "accountSessionToken",
        "accountEmail",
        "accountUserId",
        "teslaLinkId",
        "teslaVehicleVin",
        "teslaFleetTelemetry",
        "analyticsEnabled",
        "cloudEnabled",
        "includeDriveHistory",
        "safetyAcknowledged",
        "dynamicDriveTrialActivated",
        "volume",
        "outputBoostDb",
        "cabinEq",
        "driveCount",
        "lastDriveAt",
        "calibratedAt",
      ] as const) {
        expect(result[key]).toEqual(current[key]);
      }
      expect(result.favourites).toContain("gt-v8");
      expect(result.language).toBe("de");
    },
  );
});
