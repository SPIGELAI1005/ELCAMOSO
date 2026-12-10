/**
 * Christmas Special for signed-out visitors (guests): the three promoted sounds are free for
 * 30 minutes per Berlin calendar day, counted per device in localStorage only (no account, no DB,
 * no network). Signed-in accounts use the server-backed daily counter instead
 * (drive-special-cap/client-store.ts).
 *
 * The guest is offered the Sign up prompt when they stop one of these sounds, and when their
 * 30 minutes run out (playback is stopped first). See components/ChristmasGuestBridge.tsx.
 */
import {
  isChristmasSpecialActive,
  isChristmasSpecialProfile,
} from "@/lib/billing/christmas-special";
import { DRIVE_SPECIAL_DAILY_SECONDS } from "@/lib/billing/drive-special";
import { berlinDayKey } from "@/lib/guest-trial/config";

/** Same 30 minutes as signed-in accounts. */
export const CHRISTMAS_GUEST_DAILY_SECONDS = DRIVE_SPECIAL_DAILY_SECONDS;
/** Coarse counting step while a Christmas sound plays: one tick every 5 s (no per-frame work). */
export const CHRISTMAS_GUEST_TICK_SECONDS = 5;
/** A tick never credits more than this (tab was asleep / throttled). */
const MAX_CREDIT_SECONDS = 15;

const KEY = "elcamoso.christmasGuest.v1";

export interface ChristmasGuestState {
  day: string;
  used: number;
  version: number;
}

let state: ChristmasGuestState = { day: "", used: 0, version: 0 };
const listeners = new Set<() => void>();

function storage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

function load(now: number) {
  const day = berlinDayKey(now);
  if (state.day === day) return;
  let used = 0;
  try {
    const raw = storage()?.getItem(KEY);
    const saved = raw ? (JSON.parse(raw) as { day?: string; used?: number }) : null;
    if (saved?.day === day && Number.isFinite(saved.used)) used = Number(saved.used);
  } catch {
    /* corrupt / private mode */
  }
  state = { day, used, version: state.version + 1 };
}

function emit() {
  state = { ...state, version: state.version + 1 };
  try {
    storage()?.setItem(KEY, JSON.stringify({ day: state.day, used: state.used }));
  } catch {
    /* ignore */
  }
  for (const l of listeners) l();
}

export function getChristmasGuestState(now = Date.now()): ChristmasGuestState {
  load(now);
  return state;
}

export function subscribeChristmasGuest(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function christmasGuestRemainingSeconds(now = Date.now()): number {
  load(now);
  return Math.max(0, CHRISTMAS_GUEST_DAILY_SECONDS - Math.max(0, Math.floor(state.used)));
}

/** Count `seconds` of guest play (clamped to the daily allowance). */
export function tickChristmasGuest(seconds: number, now = Date.now()) {
  load(now);
  if (seconds <= 0) return;
  const credit = Math.min(seconds, MAX_CREDIT_SECONDS);
  const next = Math.min(CHRISTMAS_GUEST_DAILY_SECONDS, state.used + credit);
  if (next === state.used) return;
  state.used = next;
  emit();
}

/** Tests only. */
export function resetChristmasGuestForTests() {
  state = { day: "", used: 0, version: 0 };
  try {
    storage()?.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/**
 * True when the guest rule decides access: signed-out visitor, window open, one of the three
 * sounds. Drive+ is irrelevant for a guest (no account).
 */
export function christmasGuestGoverns(
  profileId: string,
  signedIn: boolean,
  now = Date.now(),
): boolean {
  return !signedIn && isChristmasSpecialActive(now) && isChristmasSpecialProfile(profileId);
}

export function christmasGuestAllows(
  profileId: string,
  signedIn: boolean,
  now = Date.now(),
): boolean {
  if (!christmasGuestGoverns(profileId, signedIn, now)) return false;
  return christmasGuestRemainingSeconds(now) > 0;
}

export type ChristmasGuestPromptCopy = {
  remaining: (min: number, sec: number) => string;
  /** Title when the guest stopped a Christmas sound on their own. */
  stoppedTitle: string;
  /** Title when the 30 minutes ran out. */
  timeUpTitle: string;
  body: string;
  signUp: string;
  signIn: string;
  close: string;
  signUpTitle: string;
  signUpDescription: string;
  signInTitle: string;
  signInDescription: string;
};

function langKey(language: string | undefined): "en" | "de" | "ro" {
  const key = (language ?? "en").slice(0, 2).toLowerCase();
  return key === "de" || key === "ro" ? key : "en";
}

export function christmasGuestPromptCopy(language: string | undefined): ChristmasGuestPromptCopy {
  const mmss = (m: number, s: number) => `${m}:${String(s).padStart(2, "0")}`;
  switch (langKey(language)) {
    case "de":
      return {
        remaining: (m, s) => `Christmas Special: noch ${mmss(m, s)} heute`,
        stoppedTitle: "Gefällt dir der Weihnachtssound?",
        timeUpTitle: "Die 30 Gratis-Minuten für heute sind vorbei",
        body: "Registriere dich kostenlos, um unsere besonderen Weihnachtssounds bis zum 25. Dezember jeden Tag 30 Minuten zu fahren.",
        signUp: "Registrieren",
        signIn: "Anmelden",
        close: "Später",
        signUpTitle: "Registrieren",
        signUpDescription:
          "Lege ein Konto an, um unsere besonderen Weihnachtssounds bis zum 25. Dezember 2026 jeden Tag 30 Minuten gratis zu fahren.",
        signInTitle: "Anmelden",
        signInDescription:
          "Melde dich an, um unsere besonderen Weihnachtssounds bis zum 25. Dezember 2026 jeden Tag 30 Minuten gratis zu fahren.",
      };
    case "ro":
      return {
        remaining: (m, s) => `Christmas Special: ${mmss(m, s)} rămase azi`,
        stoppedTitle: "Îți place sunetul de Crăciun?",
        timeUpTitle: "Cele 30 de minute gratuite de azi s-au terminat",
        body: "Înregistrează-te gratuit ca să conduci sunetele noastre speciale de Crăciun 30 de minute pe zi până pe 25 decembrie.",
        signUp: "Înregistrare",
        signIn: "Autentificare",
        close: "Nu acum",
        signUpTitle: "Înregistrare",
        signUpDescription:
          "Creează un cont ca să conduci sunetele noastre speciale de Crăciun gratuit, 30 de minute pe zi, până pe 25 decembrie 2026.",
        signInTitle: "Autentificare",
        signInDescription:
          "Autentifică-te ca să conduci sunetele noastre speciale de Crăciun gratuit, 30 de minute pe zi, până pe 25 decembrie 2026.",
      };
    default:
      return {
        remaining: (m, s) => `Christmas Special: ${mmss(m, s)} left today`,
        stoppedTitle: "Enjoying the Christmas sound?",
        timeUpTitle: "Today's 30 free minutes are up",
        body: "Sign up for free to drive our special Christmas sounds 30 minutes a day until 25 December.",
        signUp: "Sign up",
        signIn: "Sign in",
        close: "Not now",
        signUpTitle: "Sign up",
        signUpDescription:
          "Create an account to drive our special Christmas sounds free for 30 minutes a day until 25 December 2026.",
        signInTitle: "Sign in",
        signInDescription:
          "Sign in to drive our special Christmas sounds free for 30 minutes a day until 25 December 2026.",
      };
  }
}
