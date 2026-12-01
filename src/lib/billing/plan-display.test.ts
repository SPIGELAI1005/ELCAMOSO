import { describe, expect, it } from "vitest";

import {
  DRIVE_PLUS_PRICING,
  EARLY_ADOPTER_DISCOUNT_RATE,
  EARLY_ADOPTER_END_ISO,
  EARLY_ADOPTER_END_LABEL,
  FREE_PLAN_LIST_CENTS,
  isEarlyAdopterOfferActive,
  formatEuroAmount,
  getDrivePlusLifetimeDisplay,
  getDrivePlusMonthlyDisplay,
  getDrivePlusYearlyDisplay,
  getDriveUnlimitedDisplay,
  getFreePlanDisplay,
  getDriveMusicDisplay,
  getDrivePlusDisplay,
} from "@/lib/billing/plan-display";
import { resolveCommercialPlanId } from "@/lib/billing/checkout-request";
import { getCommercialPlan } from "@/lib/billing/stripe/plans";

/** Inside the early-adopter window George approved (ends 28 Feb 2027 23:59 Berlin). */
const DURING = Date.parse("2026-12-01T12:00:00+01:00");
/** Just after the window ends. */
const AFTER = Date.parse("2027-03-01T00:00:00+01:00");

describe("plan display", () => {
  it("ends the early-adopter display window on 28.02.2027 23:59 Berlin", () => {
    expect(EARLY_ADOPTER_END_ISO).toBe("2027-02-28T23:59:59+01:00");
    expect(EARLY_ADOPTER_END_LABEL).toBe("28.02.2027");
    expect(isEarlyAdopterOfferActive(Date.parse("2027-02-28T23:59:59+01:00"))).toBe(true);
    expect(isEarlyAdopterOfferActive(Date.parse("2027-03-01T00:00:00+01:00"))).toBe(false);
    expect(isEarlyAdopterOfferActive(DURING)).toBe(true);
    expect(isEarlyAdopterOfferActive(AFTER)).toBe(false);
  });

  it("formats euro amounts for UI and billing copy", () => {
    expect(formatEuroAmount(0)).toBe("€0");
    expect(formatEuroAmount(DRIVE_PLUS_PRICING.monthly.amountCents)).toBe("€2.80");
    expect(formatEuroAmount(DRIVE_PLUS_PRICING.yearly.amountCents)).toBe("€33.60");
  });

  it("keeps the early adopter rate for Lifetime and never strikes through Free", () => {
    expect(EARLY_ADOPTER_DISCOUNT_RATE).toBe(0.14);
    expect(FREE_PLAN_LIST_CENTS).toBe(114);
    expect(getDrivePlusLifetimeDisplay(DURING).amount).toBe("€59.67");
    expect(getDrivePlusLifetimeDisplay(DURING).listAmount).toBe("€69.38");
    expect(getDrivePlusLifetimeDisplay(DURING).badge).toBe("-14%");
    expect(getFreePlanDisplay().amount).toBe("€0");
    expect(getFreePlanDisplay()).not.toHaveProperty("listAmount");
  });

  it("yearly = monthly × 12 with explicit full prices", () => {
    const yearly = getDrivePlusYearlyDisplay(DURING);
    expect(yearly.amount).toBe("€33.60");
    expect(yearly.listAmount).toBe("€39.48");
    expect(yearly.equivalentMonthly).toBe("€2.80");
    expect(yearly.badge).toBe("-15%");
    expect(getDrivePlusMonthlyDisplay(DURING).amount).toBe("€2.80");
    expect(getDrivePlusMonthlyDisplay(DURING).listAmount).toBe("€3.29");
    expect(getFreePlanDisplay().amount).toBe("€0");
    expect(getFreePlanDisplay()).not.toHaveProperty("listAmount");
  });

  it("monthly toggle shows the monthly subscription price", () => {
    const m = getDrivePlusDisplay("monthly", DURING);
    expect(m.amount).toBe("€2.80");
    expect(m.listAmount).toBe("€3.29");
    expect(m.cadence).toBe("month");
    expect(getDriveMusicDisplay("monthly", DURING)).toEqual(m);
    expect(getDriveMusicDisplay("yearly", DURING).listAmount).toBe("€39.48");
  });

  it("Drive Unlimited: €4.99 (full €6.58) per month, €59.88 (full €78.96) per year", () => {
    const m = getDriveUnlimitedDisplay("monthly", DURING);
    expect(m.amount).toBe("€4.99");
    expect(m.listAmount).toBe("€6.58");
    const y = getDriveUnlimitedDisplay("yearly", DURING);
    expect(y.amount).toBe("€59.88");
    expect(y.listAmount).toBe("€78.96");
    expect(y.badge).toBe("-24%");
  });

  it("Drive Unlimited checkout grants both packages", () => {
    const id = resolveCommercialPlanId("drive_unlimited", "yearly");
    expect(id).toBe("drive_unlimited_yearly");
    expect(getCommercialPlan(id!).plan).toBe("DRIVE_COMPLETE");
    expect(resolveCommercialPlanId("drive_unlimited", "monthly")).toBe("drive_unlimited_monthly");
    expect(getCommercialPlan("drive_unlimited_monthly").plan).toBe("DRIVE_COMPLETE");
    expect(resolveCommercialPlanId("drive_music", "monthly")).toBe("drive_music_monthly");
    expect(getCommercialPlan("drive_music_monthly").plan).toBe("DRIVE_MUSIC");
  });

  it("hides strikethrough list prices after the early-adopter window", () => {
    const yearly = getDrivePlusYearlyDisplay(AFTER);
    expect(yearly.amount).toBe("€33.60");
    expect(yearly.listAmount).toBeUndefined();
    expect(yearly.badge).toBeUndefined();
    expect(getDrivePlusMonthlyDisplay(AFTER).listAmount).toBeUndefined();
    expect(getDriveMusicDisplay("yearly", AFTER).listAmount).toBeUndefined();
    expect(getDriveUnlimitedDisplay("monthly", AFTER).listAmount).toBeUndefined();
    expect(getDrivePlusLifetimeDisplay(AFTER).amount).toBe("€59.67");
    expect(getDrivePlusLifetimeDisplay(AFTER).listAmount).toBeUndefined();
    expect(getDrivePlusLifetimeDisplay(AFTER).badge).toBeUndefined();
  });
});
