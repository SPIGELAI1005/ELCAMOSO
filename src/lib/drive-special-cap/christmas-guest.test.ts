import { beforeEach, describe, expect, it } from "vitest";

import {
  CHRISTMAS_GUEST_DAILY_SECONDS,
  christmasGuestAllows,
  christmasGuestGoverns,
  christmasGuestPromptCopy,
  christmasGuestRemainingSeconds,
  resetChristmasGuestForTests,
  tickChristmasGuest,
} from "@/lib/drive-special-cap/christmas-guest";

const DURING = Date.parse("2026-12-12T12:00:00+01:00");
const NEXT_DAY = Date.parse("2026-12-13T00:00:30+01:00");
const AFTER = Date.parse("2026-12-26T00:00:00+01:00");

beforeEach(() => resetChristmasGuestForTests());

describe("Christmas Special guest allowance (device only)", () => {
  it("governs the three sounds for signed-out visitors inside the window only", () => {
    for (const id of ["santa-christmas-sleigh", "snowmobile", "santa-sleigh"]) {
      expect(christmasGuestGoverns(id, false, DURING)).toBe(true);
      expect(christmasGuestGoverns(id, true, DURING)).toBe(false);
      expect(christmasGuestGoverns(id, false, AFTER)).toBe(false);
    }
    expect(christmasGuestGoverns("tank", false, DURING)).toBe(false);
  });

  it("starts with 30 minutes and counts down to zero", () => {
    expect(christmasGuestRemainingSeconds(DURING)).toBe(CHRISTMAS_GUEST_DAILY_SECONDS);
    for (let i = 0; i < 10; i++) tickChristmasGuest(5, DURING);
    expect(christmasGuestRemainingSeconds(DURING)).toBe(CHRISTMAS_GUEST_DAILY_SECONDS - 50);
    expect(christmasGuestAllows("snowmobile", false, DURING)).toBe(true);
  });

  it("never allows more than 30 minutes", () => {
    for (let i = 0; i < 400; i++) tickChristmasGuest(5, DURING);
    expect(christmasGuestRemainingSeconds(DURING)).toBe(0);
    expect(christmasGuestAllows("santa-sleigh", false, DURING)).toBe(false);
  });

  it("caps a single tick so a sleeping tab cannot burn the whole allowance", () => {
    tickChristmasGuest(3600, DURING);
    expect(christmasGuestRemainingSeconds(DURING)).toBe(CHRISTMAS_GUEST_DAILY_SECONDS - 15);
  });

  it("resets on the next Berlin day", () => {
    for (let i = 0; i < 400; i++) tickChristmasGuest(5, DURING);
    expect(christmasGuestRemainingSeconds(DURING)).toBe(0);
    expect(christmasGuestRemainingSeconds(NEXT_DAY)).toBe(CHRISTMAS_GUEST_DAILY_SECONDS);
  });

  it("has EN, DE and RO prompt copy with Sign up and no list of sound names", () => {
    for (const lang of ["en", "de", "ro"]) {
      const c = christmasGuestPromptCopy(lang);
      expect(c.signUp.length).toBeGreaterThan(0);
      expect(c.stoppedTitle.length).toBeGreaterThan(0);
      expect(c.timeUpTitle.length).toBeGreaterThan(0);
      for (const name of ["Santa Christmas Sleigh", "Snowmobile", "Santa V8 Sleigh"]) {
        expect(c.body).not.toContain(name);
      }
    }
  });
});
