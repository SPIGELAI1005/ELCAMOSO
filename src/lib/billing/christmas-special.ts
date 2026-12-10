/**
 * Christmas Special: Santa Christmas Sleigh, Snowmobile and Santa V8 Sleigh are free to drive
 * for signed-in accounts, 30 shared minutes per Berlin day, until 25 December 2026 23:59
 * Europe/Berlin (exclusive end 2026-12-26T00:00:00+01:00).
 *
 * It reuses the Black Friday / Cyber Monday cap machinery (the daily counter in
 * drive-special-cap, `/api/drive-special`, the time-up notice, the banner slot and the terms
 * page) but is deliberately NOT one of DRIVE_SPECIAL_WINDOWS: those windows grant Drive the Music,
 * this one only unlocks the three profiles below. No entitlement, price, Stripe or DB change.
 *
 * Drive+ owners are never capped. Signed-out visitors get nothing from this special (same as the
 * earlier specials); they only see the banner and the sign-up prompt.
 *
 * Client-safe: pure date math. Standalone (no import from drive-special.ts) so drive-special.ts can
 * dispatch to it without an import cycle.
 */
import { entitlementsForPlan } from "@/lib/entitlements/plans";
import type { Entitlement, Plan } from "@/lib/entitlements/types";

type Lang = "en" | "de" | "ro";
function langKey(language: string | undefined): Lang {
  const key = (language ?? "en").slice(0, 2).toLowerCase();
  return key === "de" || key === "ro" ? key : "en";
}

export const CHRISTMAS_SPECIAL_NAME = "Christmas Special";
/** Anchor of its section on /legal/terms. */
export const CHRISTMAS_SPECIAL_TERMS_HASH = "christmas-special";
/** Inclusive start (Europe/Berlin): the day of the release. */
export const CHRISTMAS_SPECIAL_START_ISO = "2026-12-10T00:00:00+01:00";
export const CHRISTMAS_SPECIAL_START_MS = Date.parse(CHRISTMAS_SPECIAL_START_ISO);
/** Exclusive end (Europe/Berlin): the offer's last moment is 25 Dec 2026 23:59:59. */
export const CHRISTMAS_SPECIAL_END_ISO = "2026-12-26T00:00:00+01:00";
export const CHRISTMAS_SPECIAL_END_MS = Date.parse(CHRISTMAS_SPECIAL_END_ISO);

/** Real catalog ids: Santa Christmas Sleigh, Snowmobile, Santa V8 Sleigh (id kept as santa-sleigh). */
export const CHRISTMAS_SPECIAL_PROFILE_IDS: readonly string[] = [
  "santa-christmas-sleigh",
  "snowmobile",
  "santa-sleigh",
];

/** Christmas red (banner, Sounds group, badges). */
export const CHRISTMAS_RED = "#d32f2f";
export const CHRISTMAS_RED_DARK = "#8e1b1b";
/** Lighter red for small text on dark surfaces (contrast). */
export const CHRISTMAS_RED_TEXT = "#ff6b6b";

export function isChristmasSpecialActive(now: number = Date.now()): boolean {
  return now >= CHRISTMAS_SPECIAL_START_MS && now < CHRISTMAS_SPECIAL_END_MS;
}

export function isChristmasSpecialProfile(profileId: string): boolean {
  return CHRISTMAS_SPECIAL_PROFILE_IDS.includes(profileId);
}

/** Catalog order of the three promoted sounds, found in `profiles` (missing ones are skipped). */
export function christmasSpecialPinned<T extends { id: string }>(profiles: readonly T[]): T[] {
  const byId = new Map(profiles.map((p) => [p.id, p]));
  return CHRISTMAS_SPECIAL_PROFILE_IDS.map((id) => byId.get(id)).filter((p): p is T => Boolean(p));
}

export interface ChristmasCapUser {
  accountId: string | null | undefined;
  plan?: Plan | null;
  founderDrivePlusActive?: boolean | null;
  grantedEntitlements?: readonly Entitlement[] | null;
  trialActive?: boolean | null;
  trialEntitlements?: readonly Entitlement[] | null;
  grantedProfileIds?: readonly string[] | null;
  /** Authoritative flag when the caller already resolved entitlements. */
  hasAllSoundProfiles?: boolean | null;
}

/** True when the account already drives every engine sound (Drive+, Founder, grant or trial). */
export function userOwnsAllSounds(input: ChristmasCapUser): boolean {
  if (input.hasAllSoundProfiles) return true;
  if (input.founderDrivePlusActive) return true;
  if (input.plan && entitlementsForPlan(input.plan).includes("all_sound_profiles")) return true;
  if (input.grantedEntitlements?.includes("all_sound_profiles")) return true;
  if (input.trialActive && input.trialEntitlements?.includes("all_sound_profiles")) return true;
  return false;
}

/** The daily cap applies: signed in, inside the window, and not already owning every sound. */
export function christmasCapApplies(input: ChristmasCapUser, now: number = Date.now()): boolean {
  return Boolean(input.accountId) && isChristmasSpecialActive(now) && !userOwnsAllSounds(input);
}

/** The cap decides whether this profile may play (one of the three, not granted to the account). */
export function christmasCapGoverns(
  profileId: string,
  input: ChristmasCapUser,
  now: number = Date.now(),
): boolean {
  if (!isChristmasSpecialProfile(profileId)) return false;
  if (input.grantedProfileIds?.includes(profileId)) return false;
  return christmasCapApplies(input, now);
}

/** Banner teaser, buttons and the sounds it promotes. */
export function christmasBannerText(language: string | undefined) {
  const copy = {
    en: {
      teaser:
        "Drive Santa Christmas Sleigh, Snowmobile and Santa V8 Sleigh free for 30 minutes a day, until 25 December.",
      cta: "See the sounds",
      signup: "Sign up",
      terms: "See terms and conditions",
    },
    de: {
      teaser:
        "Fahre Santa Christmas Sleigh, Snowmobile und Santa V8 Sleigh gratis, 30 Minuten am Tag, bis 25. Dezember.",
      cta: "Zu den Sounds",
      signup: "Registrieren",
      terms: "Zu den Bedingungen",
    },
    ro: {
      teaser:
        "Condu Santa Christmas Sleigh, Snowmobile și Santa V8 Sleigh gratuit, 30 de minute pe zi, până pe 25 decembrie.",
      cta: "Vezi sunetele",
      signup: "Înregistrare",
      terms: "Vezi termenii și condițiile",
    },
  } as const;
  return copy[langKey(language)];
}

export function christmasSignUpDescription(language: string | undefined): string {
  const lang = langKey(language);
  if (lang === "de")
    return "Lege ein Konto an, um Santa Christmas Sleigh, Snowmobile und Santa V8 Sleigh bis zum 25. Dezember 2026 jeden Tag 30 Minuten gratis zu fahren.";
  if (lang === "ro")
    return "Creează un cont ca să conduci Santa Christmas Sleigh, Snowmobile și Santa V8 Sleigh gratuit, 30 de minute pe zi, până pe 25 decembrie 2026.";
  return "Create an account to drive Santa Christmas Sleigh, Snowmobile and Santa V8 Sleigh free for 30 minutes a day until 25 December 2026.";
}

export function christmasSoundsHint(language: string | undefined, signedIn: boolean): string {
  const lang = langKey(language);
  const copy = {
    en: {
      signedIn: "Free for you: 30 minutes a day across these three sounds, until 25 December.",
      signedOut:
        "Sign up to drive these three sounds free for 30 minutes a day, until 25 December.",
    },
    de: {
      signedIn: "Gratis für dich: 30 Minuten am Tag für diese drei Sounds, bis 25. Dezember.",
      signedOut:
        "Registriere dich und fahre diese drei Sounds gratis, 30 Minuten am Tag, bis 25. Dezember.",
    },
    ro: {
      signedIn:
        "Gratuit pentru tine: 30 de minute pe zi pentru aceste trei sunete, până pe 25 decembrie.",
      signedOut:
        "Înregistrează-te și condu aceste trei sunete gratuit, 30 de minute pe zi, până pe 25 decembrie.",
    },
  }[lang];
  return signedIn ? copy.signedIn : copy.signedOut;
}

export type ChristmasCapCopy = {
  remaining: (min: number, sec: number) => string;
  title: string;
  body: string;
  cta: string;
  close: string;
  /** Pricing anchor the time-up button opens (these sounds are Drive+, not music). */
  pricingHash: "drive-plus";
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Countdown pill and time-up notice, same shape as the earlier specials' cap copy. */
export function christmasCapCopy(
  language: string | undefined,
  now: number = Date.now(),
): ChristmasCapCopy {
  const lang = langKey(language);
  const returns = isChristmasSpecialActive(now + DAY_MS);
  const mmss = (m: number, s: number) => `${m}:${String(s).padStart(2, "0")}`;
  switch (lang) {
    case "de":
      return {
        remaining: (m, s) => `${CHRISTMAS_SPECIAL_NAME}: noch ${mmss(m, s)} heute`,
        title: "Die 30 Gratis-Minuten für heute sind vorbei",
        body: returns
          ? "Morgen gibt es wieder Christmas-Special-Minuten. Mit Drive+ spielst du alle Sounds ohne Tageslimit."
          : "Mit Drive+ spielst du alle Sounds ohne Tageslimit.",
        cta: "Drive+ holen",
        close: "Später",
        pricingHash: "drive-plus",
      };
    case "ro":
      return {
        remaining: (m, s) => `${CHRISTMAS_SPECIAL_NAME}: ${mmss(m, s)} rămase azi`,
        title: "Cele 30 de minute gratuite de azi s-au terminat",
        body: returns
          ? "Minutele Christmas Special revin mâine. Ia Drive+ ca să asculți toate sunetele fără limită zilnică."
          : "Ia Drive+ ca să asculți toate sunetele fără limită zilnică.",
        cta: "Ia Drive+",
        close: "Nu acum",
        pricingHash: "drive-plus",
      };
    default:
      return {
        remaining: (m, s) => `${CHRISTMAS_SPECIAL_NAME}: ${mmss(m, s)} left today`,
        title: "Today's 30 free minutes are up",
        body: returns
          ? "Your Christmas Special minutes come back tomorrow. Get Drive+ to play every sound without a daily cap."
          : "Get Drive+ to play every sound without a daily cap.",
        cta: "Get Drive+",
        close: "Not now",
        pricingHash: "drive-plus",
      };
  }
}
