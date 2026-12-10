import { describe, expect, it } from "vitest";

import {
  CHRISTMAS_SPECIAL_END_MS,
  CHRISTMAS_SPECIAL_PROFILE_IDS,
  CHRISTMAS_SPECIAL_START_MS,
  christmasBannerText,
  christmasCapApplies,
  christmasCapCopy,
  christmasCapGoverns,
  christmasSpecialPinned,
  isChristmasSpecialActive,
  userOwnsAllSounds,
} from "@/lib/billing/christmas-special";
import { driveSpecialCapCopy, driveSpecialSignUpDescription } from "@/lib/billing/drive-special";
import { buildEntitlementSnapshot } from "@/lib/entitlements/resolve";
import { resolveProfileDriveAccess } from "@/lib/entitlements/access-resolver";
import { getProfile, SOUND_PROFILES } from "@/lib/sound/profiles";
import {
  recordDriveSpecialHeartbeat,
  createMemoryDriveSpecialStore,
} from "@/lib/drive-special-cap/usage.server";
import { driveSpecialCapGoverns } from "@/lib/drive-special-cap/client-store";
import type { EntitlementUser } from "@/lib/entitlements/types";

const DURING = Date.parse("2026-12-12T12:00:00+01:00");
const LAST_MINUTE = Date.parse("2026-12-25T23:59:30+01:00");
const AFTER = Date.parse("2026-12-26T00:00:00+01:00");
const BEFORE = Date.parse("2026-12-09T23:59:00+01:00");

function user(over: Partial<EntitlementUser> = {}): EntitlementUser {
  return {
    accountId: "acc-1",
    plan: "FREE",
    subscriptionStatus: "none",
    trialStatus: "none",
    ...over,
  } as EntitlementUser;
}

describe("Christmas Special window", () => {
  it("runs from 10 Dec 00:00 until 25 Dec 23:59 Berlin and hides afterwards", () => {
    expect(isChristmasSpecialActive(BEFORE)).toBe(false);
    expect(isChristmasSpecialActive(CHRISTMAS_SPECIAL_START_MS)).toBe(true);
    expect(isChristmasSpecialActive(DURING)).toBe(true);
    expect(isChristmasSpecialActive(LAST_MINUTE)).toBe(true);
    expect(isChristmasSpecialActive(AFTER)).toBe(false);
    expect(CHRISTMAS_SPECIAL_END_MS).toBe(AFTER);
  });

  it("promotes three real catalog profiles", () => {
    expect(CHRISTMAS_SPECIAL_PROFILE_IDS).toEqual([
      "santa-christmas-sleigh",
      "snowmobile",
      "santa-sleigh",
    ]);
    for (const id of CHRISTMAS_SPECIAL_PROFILE_IDS) expect(() => getProfile(id)).not.toThrow();
    const pinned = christmasSpecialPinned(SOUND_PROFILES);
    expect(pinned.map((p) => p.id)).toEqual([...CHRISTMAS_SPECIAL_PROFILE_IDS]);
  });
});

describe("Christmas Special cap", () => {
  it("applies to signed-in accounts without Drive+ only, inside the window", () => {
    expect(christmasCapApplies({ accountId: "a", plan: "FREE" }, DURING)).toBe(true);
    expect(christmasCapApplies({ accountId: "a", plan: "DRIVE_MUSIC" }, DURING)).toBe(true);
    expect(christmasCapApplies({ accountId: null, plan: "FREE" }, DURING)).toBe(false);
    expect(christmasCapApplies({ accountId: "a", plan: "DRIVE_PLUS" }, DURING)).toBe(false);
    expect(christmasCapApplies({ accountId: "a", plan: "DRIVE_COMPLETE" }, DURING)).toBe(false);
    expect(
      christmasCapApplies({ accountId: "a", plan: "FREE", founderDrivePlusActive: true }, DURING),
    ).toBe(false);
    expect(
      christmasCapApplies(
        {
          accountId: "a",
          plan: "FREE",
          trialActive: true,
          trialEntitlements: ["all_sound_profiles"],
        },
        DURING,
      ),
    ).toBe(false);
    expect(christmasCapApplies({ accountId: "a", plan: "FREE" }, AFTER)).toBe(false);
    expect(christmasCapApplies({ accountId: "a", plan: "FREE" }, BEFORE)).toBe(false);
    expect(userOwnsAllSounds({ accountId: "a", hasAllSoundProfiles: true })).toBe(true);
  });

  it("governs only the three promoted profiles and not granted ones", () => {
    const free = { accountId: "a", plan: "FREE" as const };
    for (const id of CHRISTMAS_SPECIAL_PROFILE_IDS) {
      expect(christmasCapGoverns(id, free, DURING)).toBe(true);
      expect(driveSpecialCapGoverns(id, free, DURING)).toBe(true);
    }
    expect(christmasCapGoverns("tank", free, DURING)).toBe(false);
    expect(driveSpecialCapGoverns("tank", free, DURING)).toBe(false);
    expect(
      christmasCapGoverns("snowmobile", { ...free, grantedProfileIds: ["snowmobile"] }, DURING),
    ).toBe(false);
    expect(driveSpecialCapGoverns("snowmobile", free, AFTER)).toBe(false);
  });

  it("is flagged on the entitlement snapshot for free accounts, not Drive+ or guests", () => {
    expect(buildEntitlementSnapshot(user(), DURING).driveSpecialCapApplies).toBe(true);
    expect(
      buildEntitlementSnapshot(user({ plan: "DRIVE_PLUS" }), DURING).driveSpecialCapApplies,
    ).toBe(false);
    expect(buildEntitlementSnapshot(user({ accountId: null }), DURING).driveSpecialCapApplies).toBe(
      false,
    );
    expect(buildEntitlementSnapshot(user(), AFTER).driveSpecialCapApplies).toBe(false);
  });

  it("does not add any entitlement: Drive the Music stays locked", () => {
    const snap = buildEntitlementSnapshot(user(), DURING);
    expect(snap.entitlements).not.toContain("symphony_all");
    expect(snap.entitlements).not.toContain("all_sound_profiles");
  });

  it("unlocks the three profiles for signed-in accounts and guests in the window, then reverts", () => {
    for (const id of CHRISTMAS_SPECIAL_PROFILE_IDS) {
      const d = resolveProfileDriveAccess(id, { user: user(), now: DURING });
      expect(d.allowed).toBe(true);
      expect(d.source).toBe("drive_special");
      expect(d.expiresAtUtc).toBe(CHRISTMAS_SPECIAL_END_MS);
      expect(resolveProfileDriveAccess(id, { user: user(), now: AFTER }).allowed).toBe(false);
      // Guests may play too (30 min/day counted on the device).
      expect(
        resolveProfileDriveAccess(id, { user: user({ accountId: null }), now: DURING }).allowed,
      ).toBe(true);
      expect(
        resolveProfileDriveAccess(id, { user: user({ accountId: null }), now: AFTER }).allowed,
      ).toBe(false);
    }
    expect(resolveProfileDriveAccess("tank", { user: user(), now: DURING }).allowed).toBe(false);
  });
});

describe("Christmas Special server counter (shared 30 minutes)", () => {
  it("counts seconds for free accounts and stops at 30 minutes", async () => {
    const store = createMemoryDriveSpecialStore();
    const account = { accountId: "acc-1", plan: "FREE" as const };
    let t = DURING;
    const first = await recordDriveSpecialHeartbeat({ account, claimedSeconds: 0, now: t, store });
    expect(first.mode).toBe("capped");
    t += 30_000;
    const r = await recordDriveSpecialHeartbeat({ account, claimedSeconds: 30, now: t, store });
    expect(r.mode === "capped" && r.usedSeconds).toBe(30);
    // Drive+ owners are never counted.
    const plus = await recordDriveSpecialHeartbeat({
      account: { accountId: "acc-2", plan: "DRIVE_PLUS" },
      claimedSeconds: 30,
      now: t,
      store,
    });
    expect(plus.mode).toBe("uncapped");
    // Signed-out and outside the window.
    expect(
      (
        await recordDriveSpecialHeartbeat({
          account: { accountId: null, plan: "FREE" },
          claimedSeconds: 0,
          now: t,
          store,
        })
      ).mode,
    ).toBe("signed_out");
    expect(
      (await recordDriveSpecialHeartbeat({ account, claimedSeconds: 0, now: AFTER, store })).mode,
    ).toBe("inactive");
  });
});

describe("Christmas Special copy", () => {
  it("has EN, DE and RO banner text with the terms link and no list of sound names", () => {
    const expected = {
      en: "Drive our special Christmas sounds free for 30 minutes a day, until 25 December.",
      de: "Fahre unsere besonderen Weihnachtssounds gratis, 30 Minuten am Tag, bis 25. Dezember.",
      ro: "Condu sunetele noastre speciale de Crăciun gratuit, 30 de minute pe zi, până pe 25 decembrie.",
    } as const;
    for (const lang of ["en", "de", "ro"] as const) {
      const c = christmasBannerText(lang);
      expect(c.teaser).toBe(expected[lang]);
      for (const name of ["Santa Christmas Sleigh", "Snowmobile", "Santa V8 Sleigh"]) {
        expect(c.teaser).not.toContain(name);
      }
      expect(c.terms.length).toBeGreaterThan(0);
    }
  });

  it("drive-special copy hooks follow the Christmas Special while it is open", () => {
    expect(driveSpecialSignUpDescription("en", DURING)).toContain("special Christmas sounds");
    expect(driveSpecialSignUpDescription("en", AFTER)).not.toContain("special Christmas sounds");
    expect(driveSpecialCapCopy("en", DURING).pricingHash).toBe("drive-plus");
    expect(driveSpecialCapCopy("en", AFTER).pricingHash).toBeUndefined();
    const copy = christmasCapCopy("en", DURING);
    expect(copy.remaining(12, 5)).toBe("Christmas Special: 12:05 left today");
    expect(copy.body).toContain("come back tomorrow");
    expect(christmasCapCopy("en", Date.parse("2026-12-25T12:00:00+01:00")).body).not.toContain(
      "tomorrow",
    );
  });
});
