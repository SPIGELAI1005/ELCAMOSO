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
import { t } from "@/lib/i18n";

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

  it("shows only the charged Lifetime and Free prices, never a list or badge", () => {
    expect(EARLY_ADOPTER_DISCOUNT_RATE).toBe(0.14);
    expect(FREE_PLAN_LIST_CENTS).toBe(114);
    const lifetime = getDrivePlusLifetimeDisplay(DURING);
    expect(lifetime.amount).toBe("€59.67");
    expect(lifetime.earlyAdopterPrice).toBe(true);
    expect(lifetime).not.toHaveProperty("listAmount");
    expect(lifetime).not.toHaveProperty("badge");
    expect(getFreePlanDisplay().amount).toBe("€0");
    expect(getFreePlanDisplay()).not.toHaveProperty("listAmount");
  });

  it("yearly = monthly × 12 at the charged price, with a dated early-adopter flag", () => {
    const yearly = getDrivePlusYearlyDisplay(DURING);
    expect(yearly.amount).toBe("€33.60");
    expect(yearly.equivalentMonthly).toBe("€2.80");
    expect(yearly.earlyAdopterPrice).toBe(true);
    expect(yearly).not.toHaveProperty("listAmount");
    expect(yearly).not.toHaveProperty("badge");
    const monthly = getDrivePlusMonthlyDisplay(DURING);
    expect(monthly.amount).toBe("€2.80");
    expect(monthly.earlyAdopterPrice).toBe(true);
    expect(monthly).not.toHaveProperty("listAmount");
    expect(getFreePlanDisplay().amount).toBe("€0");
    expect(getFreePlanDisplay()).not.toHaveProperty("listAmount");
  });

  it("monthly toggle shows the monthly subscription price", () => {
    const m = getDrivePlusDisplay("monthly", DURING);
    expect(m.amount).toBe("€2.80");
    expect(m.cadence).toBe("month");
    expect(m.earlyAdopterPrice).toBe(true);
    expect(m).not.toHaveProperty("listAmount");
    expect(getDriveMusicDisplay("monthly", DURING)).toEqual(m);
    expect(getDriveMusicDisplay("yearly", DURING).amount).toBe("€33.60");
    expect(getDriveMusicDisplay("yearly", DURING)).not.toHaveProperty("listAmount");
  });

  it("Drive Unlimited: €4.99 per month, €59.88 per year, no “was” price", () => {
    const m = getDriveUnlimitedDisplay("monthly", DURING);
    expect(m.amount).toBe("€4.99");
    expect(m.earlyAdopterPrice).toBe(true);
    expect(m).not.toHaveProperty("listAmount");
    const y = getDriveUnlimitedDisplay("yearly", DURING);
    expect(y.amount).toBe("€59.88");
    expect(y).not.toHaveProperty("listAmount");
    expect(y).not.toHaveProperty("badge");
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

  it("uses a neutral dated early-adopter label in EN, DE and RO", () => {
    expect(t("en", "pricing.earlyAdopterPrice").replace("{date}", EARLY_ADOPTER_END_LABEL)).toBe(
      "Early-adopter price until 28.02.2027",
    );
    expect(t("de", "pricing.earlyAdopterPrice").replace("{date}", EARLY_ADOPTER_END_LABEL)).toBe(
      "Early-Adopter-Preis bis 28.02.2027",
    );
    expect(t("ro", "pricing.earlyAdopterPrice").replace("{date}", EARLY_ADOPTER_END_LABEL)).toBe(
      "Preț early adopter până la 28.02.2027",
    );
  });

  it("keeps the same charged prices after the window and drops the early-adopter flag", () => {
    const yearly = getDrivePlusYearlyDisplay(AFTER);
    expect(yearly.amount).toBe("€33.60");
    expect(yearly.earlyAdopterPrice).toBeUndefined();
    expect(yearly).not.toHaveProperty("listAmount");
    expect(yearly).not.toHaveProperty("badge");
    expect(getDrivePlusMonthlyDisplay(AFTER).amount).toBe("€2.80");
    expect(getDrivePlusMonthlyDisplay(AFTER).earlyAdopterPrice).toBeUndefined();
    expect(getDriveMusicDisplay("yearly", AFTER).earlyAdopterPrice).toBeUndefined();
    expect(getDriveUnlimitedDisplay("monthly", AFTER).amount).toBe("€4.99");
    expect(getDrivePlusLifetimeDisplay(AFTER).amount).toBe("€59.67");
    expect(getDrivePlusLifetimeDisplay(AFTER).earlyAdopterPrice).toBeUndefined();
  });
});
