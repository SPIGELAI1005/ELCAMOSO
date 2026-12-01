/**
 * Cloudflare Turnstile configuration (no secrets).
 * When either env var is missing, login works as before (rate limits only).
 */
export const TURNSTILE_SITE_KEY_ENV = "TURNSTILE_SITE_KEY";
export const TURNSTILE_SECRET_KEY_ENV = "TURNSTILE_SECRET_KEY";
export const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export const TURNSTILE_REQUIRED_MESSAGE = "Please complete the bot check and try again.";

function readEnv(name: string): string | undefined {
  const value = process.env[name];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

export function readTurnstileSiteKey(): string | null {
  return readEnv(TURNSTILE_SITE_KEY_ENV) ?? null;
}

export function readTurnstileSecretKey(): string | null {
  return readEnv(TURNSTILE_SECRET_KEY_ENV) ?? null;
}

export function isTurnstileConfigured(): boolean {
  return Boolean(readTurnstileSiteKey() && readTurnstileSecretKey());
}

let missingWarned = false;

/** Log once when bot protection is not configured. */
export function warnIfTurnstileUnconfigured(): void {
  if (isTurnstileConfigured() || missingWarned) return;
  missingWarned = true;
  console.warn(
    "[elcamoso] Turnstile is not configured (set TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY). Login uses rate limits only.",
  );
}

export function resetTurnstileWarningForTests(): void {
  missingWarned = false;
}
