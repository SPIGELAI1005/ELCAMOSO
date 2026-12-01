import type { CommercialPlanId } from "@/lib/billing/stripe/plans";

/** Historical 14% figure. Never show a strikethrough or “was” price derived from this. */
export const EARLY_ADOPTER_DISCOUNT_RATE = 0.14;

/**
 * End of the early-adopter label window (Europe/Berlin). While open, plan cards
 * show the charged price with a neutral “early-adopter price until …” label.
 * After this instant the label is hidden; the charged price stays the same.
 * Checkout Stripe Price IDs are unchanged.
 */
export const EARLY_ADOPTER_END_ISO = "2027-02-28T23:59:59+01:00";
export const EARLY_ADOPTER_END_MS = Date.parse(EARLY_ADOPTER_END_ISO);
/** Short label used in EN/DE/RO pricing copy. */
export const EARLY_ADOPTER_END_LABEL = "28.02.2027";

export function isEarlyAdopterOfferActive(now: number = Date.now()): boolean {
  return now <= EARLY_ADOPTER_END_MS;
}

/** Historical Free-plan list figure. Never show this as a strikethrough — Free is €0. */
export const FREE_PLAN_LIST_CENTS = 114;

/** Display amounts - keep in sync with Stripe Price configuration in the Dashboard. */
export const DRIVE_PLUS_PRICING = {
  currency: "EUR",
  monthly: {
    commercialPlanId: "drive_plus_monthly" satisfies CommercialPlanId,
    /** Charged monthly price. */
    amountCents: 280,
    /** Historical list figure — never display as a “was” price. */
    listAmountCents: 329,
  },
  yearly: {
    commercialPlanId: "drive_plus_yearly" satisfies CommercialPlanId,
    /** Charged annual price = €2.80 × 12 (George, 4 Nov 2026). */
    amountCents: 3360,
    /** Historical list figure — never display as a “was” price. */
    listAmountCents: 3948,
  },
  lifetime: {
    commercialPlanId: "drive_plus_lifetime" satisfies CommercialPlanId,
    /** One-time Lifetime price (Drive+ AND Drive the Music). */
    amountCents: 5967,
  },
} as const;

/** "Drive the Music" package - same monthly and yearly prices as Drive+. */
export const DRIVE_MUSIC_PRICING = {
  currency: "EUR",
  monthly: {
    commercialPlanId: "drive_music_monthly" satisfies CommercialPlanId,
    /** Charged monthly price. */
    amountCents: 280,
    /** Historical list figure — never display as a “was” price. */
    listAmountCents: 329,
  },
  yearly: {
    commercialPlanId: "drive_music_yearly" satisfies CommercialPlanId,
    /** Charged annual price = €2.80 × 12 (George, 4 Nov 2026). */
    amountCents: 3360,
    /** Historical list figure — never display as a “was” price. */
    listAmountCents: 3948,
  },
} as const;

/** "Drive Unlimited" package - Drive+ AND Drive the Music together. */
export const DRIVE_UNLIMITED_PRICING = {
  currency: "EUR",
  monthly: {
    commercialPlanId: "drive_unlimited_monthly" satisfies CommercialPlanId,
    /** Charged monthly price = €4.99. */
    amountCents: 499,
    /** Historical list figure — never display as a “was” price. */
    listAmountCents: 658,
  },
  yearly: {
    commercialPlanId: "drive_unlimited_yearly" satisfies CommercialPlanId,
    /** Charged annual price = €4.99 × 12. */
    amountCents: 5988,
    /** Historical list figure — never display as a “was” price. */
    listAmountCents: 7896,
  },
} as const;

export type BillingDisplayInterval = "monthly" | "yearly";

export const FREE_PLAN_FEATURES = [
  "Essential Engine profiles",
  "Tesla or browser Drive with phone pairing",
  "Latino Fiesta experience",
  "Dracula Carriage",
  "Racing V10 Engine Sound",
  "American Muscle V8 Engine Sound",
  "Drive DNA and local Journey history",
] as const;

/** Shipped Drive+ (engine package) capabilities - omit speculative or unreleased entitlements. */
export const DRIVE_PLUS_FEATURES = [
  "Every Engine personality",
  "Dynamic Drive: rev match and shift feel",
  "All Worlds",
  "Full Drive Songs and multiple remixes",
  "Full Journey history and Drive Reel",
  "Premium presets and future Experience Drops",
] as const;

/** Shipped "Drive the Music" package capabilities. */
export const DRIVE_MUSIC_FEATURES = [
  "Every music profile and Symphony genre",
  "Auto DJ: a new genre every few minutes, on the beat",
  "Highway stages from 90 to 220 km/h",
  "Fusion: machine meets music",
  "Symphony and Fusion Studio",
] as const;

/** Shipped "Drive Unlimited" capabilities: both packages. */
export const DRIVE_UNLIMITED_FEATURES = [
  "Everything in Drive+",
  "Everything in Drive the Music",
  "One subscription for both packages",
] as const;

export interface PlanPriceDisplay {
  amount: string;
  cadence: string;
  equivalentMonthly?: string;
  /** When true, show a neutral “early-adopter price until …” label. Never a strikethrough. */
  earlyAdopterPrice?: boolean;
}

export function formatEuroAmount(cents: number): string {
  const value = cents / 100;
  const decimals = cents === 0 ? 0 : 2;
  return `€${value.toFixed(decimals)}`;
}

/** List price before the early adopter discount is applied. */
export function listPriceBeforeEarlyAdopterDiscount(discountedCents: number): number {
  return Math.round(discountedCents / (1 - EARLY_ADOPTER_DISCOUNT_RATE));
}

export function getFreePlanDisplay(): { amount: string } {
  return { amount: formatEuroAmount(0) };
}

function promoFlag(now: number): { earlyAdopterPrice?: boolean } {
  return isEarlyAdopterOfferActive(now) ? { earlyAdopterPrice: true } : {};
}

export function getDrivePlusMonthlyDisplay(now: number = Date.now()): PlanPriceDisplay {
  return monthlyDisplay(DRIVE_PLUS_PRICING.monthly.amountCents, now);
}

export function getDrivePlusYearlyDisplay(now: number = Date.now()): PlanPriceDisplay {
  return yearlyDisplay(DRIVE_PLUS_PRICING.yearly.amountCents, now);
}

function monthlyDisplay(amountCents: number, now: number = Date.now()): PlanPriceDisplay {
  return {
    amount: formatEuroAmount(amountCents),
    ...promoFlag(now),
    cadence: "month",
  };
}

/** Kept for tests and historical math. Do not show this as a “was” price. */
export function discountBadge(amountCents: number, listCents: number): string {
  return `-${Math.round((1 - amountCents / listCents) * 100)}%`;
}

function yearlyDisplay(amountCents: number, now: number = Date.now()): PlanPriceDisplay {
  return {
    amount: formatEuroAmount(amountCents),
    ...promoFlag(now),
    cadence: "year",
    equivalentMonthly: formatEuroAmount(Math.round(amountCents / 12)),
  };
}

export function getDriveUnlimitedYearlyDisplay(now: number = Date.now()): PlanPriceDisplay {
  return yearlyDisplay(DRIVE_UNLIMITED_PRICING.yearly.amountCents, now);
}

export function getDriveUnlimitedDisplay(
  interval: BillingDisplayInterval,
  now: number = Date.now(),
): PlanPriceDisplay {
  if (interval === "monthly") {
    return monthlyDisplay(DRIVE_UNLIMITED_PRICING.monthly.amountCents, now);
  }
  return getDriveUnlimitedYearlyDisplay(now);
}

export function getDrivePlusDisplay(
  interval: BillingDisplayInterval,
  now: number = Date.now(),
): PlanPriceDisplay {
  return interval === "monthly" ? getDrivePlusMonthlyDisplay(now) : getDrivePlusYearlyDisplay(now);
}

export function getDriveMusicDisplay(
  interval: BillingDisplayInterval,
  now: number = Date.now(),
): PlanPriceDisplay {
  if (interval === "monthly") {
    return monthlyDisplay(DRIVE_MUSIC_PRICING.monthly.amountCents, now);
  }
  return getDriveMusicYearlyDisplay(now);
}

export function getDriveMusicYearlyDisplay(now: number = Date.now()): PlanPriceDisplay {
  return yearlyDisplay(DRIVE_MUSIC_PRICING.yearly.amountCents, now);
}

/** One-time Drive+ Lifetime — charged price only, with the early-adopter label while the window is open. */
export function getDrivePlusLifetimeDisplay(now: number = Date.now()): PlanPriceDisplay {
  const amountCents = DRIVE_PLUS_PRICING.lifetime.amountCents;
  return {
    amount: formatEuroAmount(amountCents),
    ...promoFlag(now),
    cadence: "once",
  };
}
