import { randomUUID } from "node:crypto";
import {
  canonicalAccountEmail,
  emailsAreSameAccount,
  normalizeAccountEmail,
} from "@/lib/account/canonical-email";
import {
  ACCOUNT_SESSION_TTL_MS,
  MAGIC_LINK_TTL_MS,
  consumeMagicLink,
  createMagicLinkToken,
  createUserForEmail,
  registerUserEmail,
  deleteAccountSession,
  isAccountDeleted,
  hashToken,
  readAccountSession,
  resolveUserIdForEmail,
  saveAccountSession,
  saveMagicLink,
  type AccountSession,
} from "@/lib/account/session-store";
import { isGoogleOAuthConfigured } from "@/lib/account/google-oauth-config";
import {
  buildGoogleAuthorizeUrl,
  consumeGoogleOAuthState,
  createGoogleOAuthState,
  exchangeGoogleAuthorizationCode,
  mintGoogleOAuthPendingCookie,
  verifyExchangedGoogleIdToken,
} from "@/lib/account/google-oauth";
import { mintAccountSessionTicket, verifyAccountSessionTicket } from "@/lib/account/session-ticket";
import { isProductionRuntime } from "@/lib/account/session-cookie";
import { sanitizeReturnTo } from "@/lib/account/return-to";
import {
  AGE_CONFIRMATION_REQUIRED_MESSAGE,
  TERMS_ACCEPTANCE_REQUIRED_MESSAGE,
  assertSignupConsentsForNewAccount,
} from "@/lib/account/age-confirmation";
import { readTurnstileSiteKey } from "@/lib/account/turnstile";
import { assertTurnstileIfConfigured } from "@/lib/account/turnstile.server";
import { assertAllowedAuthOrigin } from "@/lib/billing/checkout-origin";
import { isEmailOtpConfigured, readSupabaseAuthConfig } from "@/lib/account/supabase-config";
import {
  buildSupabaseGoogleAuthorizeUrl,
  exchangeSupabasePkceCode,
} from "@/lib/account/supabase-google";
import {
  assertEmailOtpSendAllowed,
  assertEmailOtpVerifyAllowed,
  clearEmailOtpVerifyFailures,
  recordEmailOtpVerifyFailure,
  secondsRemaining,
  EMAIL_OTP_RESEND_COOLDOWN_MS,
} from "@/lib/account/email-otp-rate-limit";
import {
  clearPendingEmailOtp,
  readPendingEmailOtp,
  savePendingEmailOtp,
} from "@/lib/account/email-otp-pending";
import { EmailOtpProviderError, getEmailOtpProvider } from "@/lib/account/email-otp-provider";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export { normalizeAccountEmail, canonicalAccountEmail };

export function isValidAccountEmail(email: string): boolean {
  return EMAIL_RE.test(normalizeAccountEmail(email));
}

/** Raised when the durable account lookup fails and we must not mint a new id. */
export const ACCOUNT_LOOKUP_FAILED_MESSAGE = "Account lookup failed. Please try again.";

export interface RequestSignInResult {
  ok: true;
  message: string;
  /** Development-only instant verification URL. */
  verifyUrl?: string;
  /** Always false today: this path does not send email. */
  sent?: boolean;
}

export interface VerifyMagicLinkResult {
  /** Signed session ticket for the HttpOnly cookie (not a raw bearer for localStorage). */
  sessionToken: string;
  userId: string;
  email: string;
  expiresAt: number;
}

export interface BeginGoogleSignInResult {
  available: boolean;
  authorizeUrl?: string;
  /** Server-only: signed PKCE/state payload for the pending OAuth cookie. */
  pendingCookie?: string;
  message?: string;
}

/** Client-safe Google completion payload - never includes Google tokens or session secrets. */
export interface CompleteGoogleSignInPublicResult {
  userId: string;
  email: string;
  expiresAt: number;
  returnTo: string;
}

export interface CompleteGoogleSignInResult extends CompleteGoogleSignInPublicResult {
  /** Server-only: used to set the HttpOnly session cookie. Never send to the browser. */
  sessionToken: string;
}

/** Production cannot safely fall back to per-instance session state. */
function durableSessionsRequired(): boolean {
  return isProductionRuntime();
}

function hasSessionDb(): boolean {
  return Boolean(process.env["DATABASE_URL"]);
}

/** Only issue a cookie after durable persistence succeeds. */
async function persistSessionDurably(session: AccountSession): Promise<void> {
  if (!hasSessionDb()) {
    if (durableSessionsRequired()) throw new Error("Account sessions are not configured.");
    return;
  }
  const { persistAccountSession } = await import("@/lib/account/session-persistence.server");
  await persistAccountSession(session);
  // Founder allocation is deliberately not a prerequisite for secure sign-in.
  try {
    const { claimFounderSeat } = await import("@/lib/founders/founders.server");
    await claimFounderSeat(session.userId, session.email, session.createdAt);
  } catch (error) {
    console.error("[account] founder claim failed", error instanceof Error ? error.message : error);
  }
}

/**
 * With DATABASE_URL, the same verified email always maps to the same account id on every
 * instance (users table), so purchases stay attached across sign-ins and cold starts.
 */
async function syncDurableUserIdForEmail(
  email: string,
  consents?: { ageConfirmed: boolean; termsAccepted: boolean },
): Promise<void> {
  if (!process.env["DATABASE_URL"]) return;
  const canonical = canonicalAccountEmail(email);
  const { resolveDurableUserIdForEmail } = await import("@/lib/billing/durable-state.server");
  const durableId = await resolveDurableUserIdForEmail(canonical, () => {
    // Re-check at the exact moment a new durable account is needed. A previously
    // existing account could have been deleted between verification and issuance.
    if (consents && !consents.ageConfirmed) throw new Error(AGE_CONFIRMATION_REQUIRED_MESSAGE);
    if (consents && !consents.termsAccepted) throw new Error(TERMS_ACCEPTANCE_REQUIRED_MESSAGE);
    return randomUUID();
  });
  if (!durableId) throw new Error(ACCOUNT_LOOKUP_FAILED_MESSAGE);
  registerUserEmail(canonical, durableId);
}

/**
 * Point an existing session ticket at the durable user id for this email.
 * Existing duplicate accounts still resolve to the preferred account while both are live.
 * A deleted/merged-away identity must reauthenticate; session validation never remaps it.
 * On lookup failure, keep the ticket id (do not mint a new one).
 */
export async function resolveSessionUserId(session: {
  userId: string;
  email: string;
}): Promise<string> {
  if (!process.env["DATABASE_URL"]) return session.userId;
  try {
    const { resolveDurableUserIdForEmail } = await import("@/lib/billing/durable-state.server");
    const durableId = await resolveDurableUserIdForEmail(session.email);
    return durableId ?? session.userId;
  } catch (error) {
    console.error(
      "[account] session user resolve failed",
      error instanceof Error ? error.message : error,
    );
    return session.userId;
  }
}

function createSessionToken(): string {
  return createMagicLinkToken();
}

/**
 * Mint an ELCAMOSO session for a *verified* email identity.
 * Preserves existing userId / Stripe mapping via createUserForEmail.
 * Never call with an unverified client-supplied email.
 */
export async function createSessionFromVerifiedEmail(
  email: string,
  now = Date.now(),
): Promise<VerifyMagicLinkResult> {
  if (!hasSessionDb() && durableSessionsRequired())
    throw new Error("Account sessions are not configured.");
  const canonical = canonicalAccountEmail(email);
  let userId = resolveUserIdForEmail(canonical);
  if (!userId) {
    if (process.env["DATABASE_URL"]) {
      throw new Error(ACCOUNT_LOOKUP_FAILED_MESSAGE);
    }
    userId = createUserForEmail(canonical);
  }
  const sessionToken = createSessionToken();
  const session: AccountSession = {
    token: sessionToken,
    userId,
    email: canonical,
    expiresAt: now + ACCOUNT_SESSION_TTL_MS,
    createdAt: now,
  };
  const signedTicket = mintAccountSessionTicket(session);
  await persistSessionDurably(session);
  if (!hasSessionDb()) saveAccountSession(session);
  return {
    sessionToken: signedTicket,
    userId,
    email: canonical,
    expiresAt: session.expiresAt,
  };
}

/** @deprecated Prefer createSessionFromVerifiedEmail — same behaviour. */
function createSessionForEmail(email: string, now = Date.now()): Promise<VerifyMagicLinkResult> {
  return createSessionFromVerifiedEmail(email, now);
}

export function getEmailOtpAvailability(): {
  available: boolean;
  resendCooldownSeconds: number;
  turnstileSiteKey: string | null;
} {
  return {
    available: isEmailOtpConfigured(),
    resendCooldownSeconds: Math.ceil(EMAIL_OTP_RESEND_COOLDOWN_MS / 1000),
    turnstileSiteKey: readTurnstileSiteKey(),
  };
}

export interface RequestEmailOtpResult {
  ok: true;
  /** Generic message — does not disclose whether the account exists. */
  message: string;
  resendCooldownSeconds: number;
}

export interface VerifyEmailOtpResult extends VerifyMagicLinkResult {
  returnTo: string;
}

export async function requestEmailOtp(input: {
  email: string;
  returnTo?: string | undefined;
  clientKey?: string | null | undefined;
  now?: number | undefined;
  ageConfirmed?: boolean | undefined;
  termsAccepted?: boolean | undefined;
  turnstileToken?: string | null | undefined;
}): Promise<RequestEmailOtpResult> {
  const now = input.now ?? Date.now();
  const normalized = normalizeAccountEmail(input.email);
  if (!isValidAccountEmail(normalized)) {
    throw new Error("Enter a valid email address");
  }
  if (!isEmailOtpConfigured()) {
    throw new Error("Email code sign-in is not configured on this server.");
  }

  await assertTurnstileIfConfigured(input.turnstileToken);

  const limited = await assertEmailOtpSendAllowed({
    email: normalized,
    clientKey: input.clientKey,
    now,
  });
  if (!limited.ok) {
    throw new Error(
      `Please wait ${secondsRemaining(limited.retryAfterMs)}s before requesting another code.`,
    );
  }

  savePendingEmailOtp(normalized, input.returnTo ?? "/drive", now, {
    ageConfirmed: Boolean(input.ageConfirmed),
    termsAccepted: Boolean(input.termsAccepted),
  });

  try {
    await getEmailOtpProvider().sendOtp(normalized);
  } catch (error) {
    if (error instanceof EmailOtpProviderError && error.code === "misconfigured") {
      throw new Error("Email code sign-in is not configured on this server.");
    }
    // Same generic message for provider failures — avoid account-existence disclosure.
    throw new Error("Could not send a sign-in code. Try again later.");
  }

  // Never log the code. Always return a non-disclosing success message.
  return {
    ok: true,
    message: "If that email can receive mail, a six-digit sign-in code is on its way.",
    resendCooldownSeconds: Math.ceil(EMAIL_OTP_RESEND_COOLDOWN_MS / 1000),
  };
}

export async function verifyEmailOtp(input: {
  email: string;
  code: string;
  returnTo?: string | undefined;
  now?: number | undefined;
  ageConfirmed?: boolean | undefined;
  termsAccepted?: boolean | undefined;
}): Promise<VerifyEmailOtpResult> {
  const now = input.now ?? Date.now();
  const normalized = normalizeAccountEmail(input.email);
  const code = input.code.replace(/\s+/g, "").trim();

  if (!isValidAccountEmail(normalized)) {
    throw new Error("Enter a valid email address");
  }
  if (!/^\d{6}$/.test(code)) {
    throw new Error("Enter the six-digit code from your email.");
  }
  if (!isEmailOtpConfigured()) {
    throw new Error("Email code sign-in is not configured on this server.");
  }

  const limited = await assertEmailOtpVerifyAllowed({ email: normalized, now });
  if (!limited.ok) {
    throw new Error(
      `Too many attempts. Wait ${secondsRemaining(limited.retryAfterMs)}s and try again.`,
    );
  }

  let providerVerified = false;
  try {
    const verified = await getEmailOtpProvider().verifyOtp(normalized, code);
    providerVerified = true;
    // Identity comes from the provider after verification — never from an unverified client claim alone.
    const pending = readPendingEmailOtp(normalized, now);
    const consents = {
      ageConfirmed: Boolean(pending?.ageConfirmed || input.ageConfirmed),
      termsAccepted: Boolean(pending?.termsAccepted || input.termsAccepted),
    };
    await assertSignupConsentsForNewAccount(verified.email, consents);
    await syncDurableUserIdForEmail(verified.email, consents);
    const session = await createSessionFromVerifiedEmail(verified.email, now);
    await clearEmailOtpVerifyFailures(normalized);
    clearPendingEmailOtp(normalized);
    const returnTo = sanitizeReturnTo(pending?.returnTo ?? input.returnTo ?? "/drive");
    return { ...session, returnTo };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === "Please confirm that you are at least 16 years old." ||
        error.message === "Please accept the Terms of Use and Privacy Policy.")
    ) {
      throw error;
    }
    if (providerVerified) {
      // The upstream code was valid but a durable sign-in could not be completed.
      // Do not punish a user with OTP throttling for our storage outage.
      throw new Error("Could not complete sign-in. Please try again with a new code.");
    }
    await recordEmailOtpVerifyFailure(normalized, now);
    if (error instanceof EmailOtpProviderError && error.code === "invalid_or_expired") {
      throw new Error("That code is invalid or has expired.");
    }
    if (
      error instanceof Error &&
      /six-digit|valid email|not configured|Too many|at least 16|Terms of Use/i.test(error.message)
    ) {
      throw error;
    }
    throw new Error("That code is invalid or has expired.");
  }
}

export function requestAccountSignIn(
  email: string,
  returnTo: string,
  origin: string,
  now = Date.now(),
  trustedHost?: string | null,
): RequestSignInResult {
  const normalized = normalizeAccountEmail(email);
  if (!isValidAccountEmail(normalized)) {
    throw new Error("Enter a valid email address");
  }

  const safeOrigin = assertAllowedAuthOrigin(origin, trustedHost);
  const isDev = (process.env["ELCAMOSO_ENV"] ?? "development") === "development";

  // This path does not send email. Never tell the user a message was sent.
  if (!isDev) {
    return {
      ok: true,
      sent: false,
      message: "Email sign-in with a link is not available. Please use the six-digit code instead.",
    };
  }

  const token = createMagicLinkToken();
  saveMagicLink({
    tokenHash: hashToken(token),
    email: normalized,
    returnTo: sanitizeReturnTo(returnTo),
    expiresAt: now + MAGIC_LINK_TTL_MS,
    consumedAt: null,
  });

  const verifyPath = `/auth/account/callback?token=${encodeURIComponent(token)}&returnTo=${encodeURIComponent(sanitizeReturnTo(returnTo))}`;
  const verifyUrl = `${safeOrigin.replace(/\/$/, "")}${verifyPath}`;

  return {
    ok: true,
    sent: false,
    message: "Use the secure link below to continue. This link was not emailed.",
    verifyUrl,
  };
}

export async function verifyAccountMagicLink(
  token: string,
  now = Date.now(),
): Promise<VerifyMagicLinkResult> {
  const pending = consumeMagicLink(token, now);
  if (!pending) throw new Error("Sign-in link expired or invalid");
  await syncDurableUserIdForEmail(pending.email);
  return createSessionForEmail(pending.email, now);
}

export function getGoogleSignInAvailability(): {
  available: boolean;
  turnstileSiteKey: string | null;
} {
  return {
    available: isGoogleOAuthConfigured() || readSupabaseAuthConfig() != null,
    turnstileSiteKey: readTurnstileSiteKey(),
  };
}

export function beginGoogleSignIn(
  returnTo: string,
  origin?: string,
  options?: { ageConfirmed?: boolean; termsAccepted?: boolean },
): BeginGoogleSignInResult {
  // Fallback: Google via Supabase Auth (provider configured in the Supabase dashboard).
  if (!isGoogleOAuthConfigured() && readSupabaseAuthConfig() && origin) {
    const { state, codeChallenge, pending } = createGoogleOAuthState(sanitizeReturnTo(returnTo), {
      ageConfirmed: Boolean(options?.ageConfirmed),
      termsAccepted: Boolean(options?.termsAccepted),
    });
    pending.provider = "supabase";
    return {
      available: true,
      authorizeUrl: buildSupabaseGoogleAuthorizeUrl(origin, state, codeChallenge),
      pendingCookie: mintGoogleOAuthPendingCookie(pending),
    };
  }
  if (!isGoogleOAuthConfigured()) {
    return {
      available: false,
      message: "Google sign-in is not configured on this server.",
    };
  }
  const { state, codeChallenge, nonce, pending } = createGoogleOAuthState(
    sanitizeReturnTo(returnTo),
    {
      ageConfirmed: Boolean(options?.ageConfirmed),
      termsAccepted: Boolean(options?.termsAccepted),
    },
  );
  return {
    available: true,
    authorizeUrl: buildGoogleAuthorizeUrl(state, codeChallenge, nonce),
    pendingCookie: mintGoogleOAuthPendingCookie(pending),
  };
}

export async function completeGoogleSignIn(
  code: string,
  state: string,
  now = Date.now(),
  pendingCookie?: string | null,
): Promise<CompleteGoogleSignInResult> {
  if (!code.trim()) {
    throw new Error("Missing Google sign-in response.");
  }
  if (!state.trim()) {
    throw new Error("Missing Google OAuth state.");
  }
  const pending = consumeGoogleOAuthState(state, now, pendingCookie);
  if (!pending) throw new Error("Google sign-in expired. Try again.");

  if (pending.provider === "supabase") {
    const email = await exchangeSupabasePkceCode(code, pending.codeVerifier);
    const consents = {
      ageConfirmed: Boolean(pending.ageConfirmed),
      termsAccepted: Boolean(pending.termsAccepted),
    };
    await assertSignupConsentsForNewAccount(email, consents);
    await syncDurableUserIdForEmail(email, consents);
    return { ...(await createSessionForEmail(email, now)), returnTo: pending.returnTo };
  }

  const tokens = await exchangeGoogleAuthorizationCode(code, pending.codeVerifier);
  // Google access/refresh tokens are discarded after ID token verification - never stored or returned.
  const idToken = tokens.id_token;
  if (!idToken) throw new Error("Google token response missing id_token.");
  const claims = await verifyExchangedGoogleIdToken(idToken, pending.nonce);
  const consents = {
    ageConfirmed: Boolean(pending.ageConfirmed),
    termsAccepted: Boolean(pending.termsAccepted),
  };
  await assertSignupConsentsForNewAccount(claims.email, consents);
  await syncDurableUserIdForEmail(claims.email, consents);
  const session = await createSessionForEmail(claims.email, now);
  return {
    ...session,
    returnTo: pending.returnTo,
  };
}

/**
 * A signature authenticates claims, not continued access. Never restore revoked, missing,
 * expired, or orphaned sessions from a ticket. In dev without DB, restart invalidates sessions.
 */
export async function getAccountSession(
  sessionToken: string,
  now = Date.now(),
): Promise<AccountSession | null> {
  if (typeof sessionToken !== "string" || !sessionToken.trim() || sessionToken.length > 4096)
    return null;
  try {
    if (!hasSessionDb() && durableSessionsRequired()) return null;
    const fromTicket = verifyAccountSessionTicket(sessionToken, now);
    if (!fromTicket && sessionToken.includes(".")) return null;
    const rawToken = fromTicket?.token ?? sessionToken;
    const stored = hasSessionDb()
      ? await (
          await import("@/lib/account/session-persistence.server")
        ).readActiveAccountSession(rawToken, now)
      : readAccountSession(rawToken, now);
    if (!stored || isAccountDeleted(stored.userId)) return null;
    if (
      fromTicket &&
      (fromTicket.userId !== stored.userId ||
        !emailsAreSameAccount(fromTicket.email, stored.email) ||
        fromTicket.createdAt !== stored.createdAt ||
        fromTicket.expiresAt !== stored.expiresAt)
    )
      return null;
    return stored;
  } catch {
    // No stale local/cookie fallback when the shared session authority is unavailable.
    return null;
  }
}

export async function requireAccountSession(
  sessionToken: string,
  now = Date.now(),
): Promise<AccountSession> {
  const session = await getAccountSession(sessionToken, now);
  if (!session) throw new Error("Authentication required");
  return session;
}

export async function signOutAccount(sessionToken: string): Promise<void> {
  if (typeof sessionToken !== "string" || !sessionToken.trim() || sessionToken.length > 4096)
    return;
  // Do not call getAccountSession here: DB failure would look like an invalid session
  // and a falsely successful logout. Revoke the verified raw token directly.
  const ticket = verifyAccountSessionTicket(sessionToken);
  if (!ticket && sessionToken.includes(".")) return;
  const rawToken = ticket?.token ?? sessionToken;
  if (hasSessionDb()) {
    const { revokeAccountSession } = await import("@/lib/account/session-persistence.server");
    await revokeAccountSession(rawToken);
  } else if (durableSessionsRequired()) {
    throw new Error("Could not confirm sign-out. Please try again.");
  }
  deleteAccountSession(rawToken);
  deleteAccountSession(sessionToken);
}

export { sanitizeReturnTo } from "@/lib/account/return-to";

export function toPublicGoogleSignInResult(
  result: CompleteGoogleSignInResult,
): CompleteGoogleSignInPublicResult {
  return {
    userId: result.userId,
    email: result.email,
    expiresAt: result.expiresAt,
    returnTo: result.returnTo,
  };
}
