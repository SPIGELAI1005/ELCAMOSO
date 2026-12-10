/** Commercial plan - independent of Stripe product/price ids. */
/**
 * Packages (George, 2 Nov 2026):
 * - DRIVE_PLUS: premium engine sounds + drive features (no music).
 * - DRIVE_MUSIC: "Drive the Music" — every music profile / Symphony genre incl. Auto DJ.
 * - DRIVE_COMPLETE: both packages (Lifetime, Founders, admins).
 */
export type Plan = "FREE" | "DRIVE_PLUS" | "DRIVE_MUSIC" | "DRIVE_COMPLETE";

/** Feature capability granted to a user. Never derived from Stripe directly. */
export type Entitlement =
  | "basic_drive"
  | "basic_sound_profiles"
  | "dynamic_drive"
  | "virtual_transmission"
  | "rev_match"
  | "advanced_transients"
  | "phone_sensor"
  | "all_sound_profiles"
  | "advanced_controls"
  | "vehicle_telemetry"
  | "symphony_essential"
  | "symphony_all"
  | "worlds_sampler"
  | "worlds_all"
  | "fusion"
  | "drive_dna"
  | "drive_song_basic"
  | "drive_song_full"
  | "drive_reel"
  | "journey_history_local"
  | "journey_history_full"
  | "journey_remix"
  | "basic_share"
  | "studio_sound"
  | "studio_symphony"
  | "studio_fusion"
  | "premium_presets"
  | "experience_drops";

/** Paid subscription lifecycle (billing authority updates this later via webhooks). */
export type SubscriptionStatus = "none" | "active" | "trialing" | "past_due" | "canceled";

/** Temporary trial overlay - can grant entitlements beyond the base plan. */
export type TrialStatus = "none" | "active" | "expired";

/** User entitlement context - source of truth for feature gates (not Stripe). */
export interface EntitlementUser {
  /** ELCAMOSO account id when authenticated; null for anonymous default. */
  accountId: string | null;
  plan: Plan;
  subscriptionStatus: SubscriptionStatus;
  trialStatus: TrialStatus;
  /** Extra entitlements while trial is active (unioned with plan entitlements). */
  trialEntitlements?: readonly Entitlement[];
  /** UTC epoch ms when trial ends; null = no time limit (dev only). */
  trialEndsAt?: number | null;
  /** Active purchased / grandfathered / reward profile unlocks (server-authored). */
  grantedProfileIds?: readonly string[];
  /** Active reward entitlement unlocks (server-authored). */
  grantedEntitlements?: readonly Entitlement[];
  /** Monotonic revision for cache invalidation when server snapshot updates. */
  revision?: number;
  /** Founders Pack status (server-authored); null/undefined = not a Founder. */
  founder?: FounderInfo | null;
}

export interface FounderInfo {
  since: number;
  seat: number | null;
  drivePlusUntil: number;
  drivePlusActive: boolean;
  testCrewOptIn: boolean;
}

/** Resolved entitlement state for UI and gates. */
export interface EntitlementSnapshot {
  plan: Plan;
  subscriptionStatus: SubscriptionStatus;
  trialStatus: TrialStatus;
  entitlements: readonly Entitlement[];
  trialActive: boolean;
  revision: number;
  /** Server-authored profile unlocks still valid at snapshot UTC time. */
  grantedProfileIds: readonly string[];
  /** UTC epoch ms when the current offline lease tip expires; null if none issued. */
  offlineLeaseExpiresAt: number | null;
  /** Founders Pack status; null when not a Founder. */
  founder?: FounderInfo | null;
  /**
   * True when Drive the Music is granted only by the Black Friday Special, so
   * the 30-minute per Berlin-day cap applies. False for purchasers, Founders
   * with an active Drive Unlimited perk, and logged-out visitors. Also true for signed-in
   * accounts without Drive+ while the Christmas Special runs (three engine sounds, same cap).
   */
  driveSpecialCapApplies: boolean;
}
