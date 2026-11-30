import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";

export const getAccountSessionFn = createServerFn({ method: "POST" })
  .inputValidator((data: { sessionToken?: string | null } = {}) => data)
  .handler(async ({ data }) => {
    const { getAccountSession, resolveSessionUserId } = await import("@/lib/account/auth-service");
    const { tryResolveRequestSessionToken } = await import("@/lib/account/session-cookies.server");
    const token = tryResolveRequestSessionToken(data.sessionToken);
    if (!token) return { authenticated: false as const, isAdmin: false as const };
    const session = getAccountSession(token);
    if (!session) return { authenticated: false as const, isAdmin: false as const };
    const userId = await resolveSessionUserId(session);
    let isAdmin = false;
    try {
      const { requireAdmin } = await import("@/lib/admin/admin-store.server");
      await requireAdmin(token);
      isAdmin = true;
    } catch {
      isAdmin = false;
    }
    return {
      authenticated: true as const,
      userId,
      email: session.email,
      expiresAt: session.expiresAt,
      isAdmin,
    };
  });

export const requestAccountSignInFn = createServerFn({ method: "POST" })
  .inputValidator((data: { email: string; returnTo?: string; origin: string }) => data)
  .handler(async ({ data }) => {
    const { requestAccountSignIn } = await import("@/lib/account/auth-service");
    const host = getRequestHeader("host");
    return requestAccountSignIn(
      data.email,
      data.returnTo ?? "/drive?activateTrial=1",
      data.origin,
      Date.now(),
      host,
    );
  });

export const verifyAccountMagicLinkFn = createServerFn({ method: "POST" })
  .inputValidator((data: { token: string }) => data)
  .handler(async ({ data }) => {
    const { verifyAccountMagicLink } = await import("@/lib/account/auth-service");
    const { setAccountSessionCookie } = await import("@/lib/account/session-cookies.server");
    const verified = await verifyAccountMagicLink(data.token);
    setAccountSessionCookie(verified.sessionToken, verified.expiresAt);
    return {
      userId: verified.userId,
      email: verified.email,
      expiresAt: verified.expiresAt,
    };
  });

export const getGoogleSignInStatusFn = createServerFn({ method: "GET" }).handler(async () => {
  const { getGoogleSignInAvailability } = await import("@/lib/account/auth-service");
  return getGoogleSignInAvailability();
});

export const beginGoogleSignInFn = createServerFn({ method: "POST" })
  .inputValidator((data: { returnTo?: string; ageConfirmed?: boolean }) => data)
  .handler(async ({ data }) => {
    const { beginGoogleSignIn } = await import("@/lib/account/auth-service");
    const { setGoogleOAuthPendingCookie } = await import("@/lib/account/session-cookies.server");
    const started = beginGoogleSignIn(data.returnTo ?? "/drive?activateTrial=1", undefined, {
      ageConfirmed: Boolean(data.ageConfirmed),
    });
    if (started.available && started.pendingCookie) {
      setGoogleOAuthPendingCookie(started.pendingCookie);
    }
    // Never return pendingCookie / secrets to the browser.
    return {
      available: started.available,
      authorizeUrl: started.authorizeUrl,
      message: started.message,
    };
  });

export const completeGoogleSignInFn = createServerFn({ method: "POST" })
  .inputValidator((data: { code: string; state: string }) => data)
  .handler(async ({ data }) => {
    const { completeGoogleSignIn, toPublicGoogleSignInResult } =
      await import("@/lib/account/auth-service");
    const { readGoogleOAuthPendingCookie, setAccountSessionCookie, clearGoogleOAuthPendingCookie } =
      await import("@/lib/account/session-cookies.server");
    const result = await completeGoogleSignIn(
      data.code,
      data.state,
      Date.now(),
      readGoogleOAuthPendingCookie(),
    );
    setAccountSessionCookie(result.sessionToken, result.expiresAt);
    clearGoogleOAuthPendingCookie();
    return toPublicGoogleSignInResult(result);
  });

export const signOutAccountFn = createServerFn({ method: "POST" })
  .inputValidator((data: { sessionToken?: string | null } = {}) => data)
  .handler(async ({ data }) => {
    const { signOutAccount } = await import("@/lib/account/auth-service");
    const { tryResolveRequestSessionToken, clearAccountSessionCookie } =
      await import("@/lib/account/session-cookies.server");
    const token = tryResolveRequestSessionToken(data.sessionToken);
    if (token) signOutAccount(token);
    clearAccountSessionCookie();
    return { ok: true as const };
  });

export const getEmailOtpStatusFn = createServerFn({ method: "GET" }).handler(async () => {
  const { getEmailOtpAvailability } = await import("@/lib/account/auth-service");
  return getEmailOtpAvailability();
});

export const requestEmailOtpFn = createServerFn({ method: "POST" })
  .inputValidator((data: { email: string; returnTo?: string; clientKey?: string | null; ageConfirmed?: boolean }) => data)
  .handler(async ({ data }) => {
    const { requestEmailOtp } = await import("@/lib/account/auth-service");
    return requestEmailOtp({
      email: data.email,
      returnTo: data.returnTo ?? "/drive",
      clientKey: data.clientKey ?? null,
      ageConfirmed: Boolean(data.ageConfirmed),
    });
  });

export const verifyEmailOtpFn = createServerFn({ method: "POST" })
  .inputValidator((data: { email: string; code: string; returnTo?: string; ageConfirmed?: boolean }) => data)
  .handler(async ({ data }) => {
    const { verifyEmailOtp } = await import("@/lib/account/auth-service");
    const { setAccountSessionCookie } = await import("@/lib/account/session-cookies.server");
    const verified = await verifyEmailOtp({
      email: data.email,
      code: data.code,
      returnTo: data.returnTo ?? "/drive",
      ageConfirmed: Boolean(data.ageConfirmed),
    });
    setAccountSessionCookie(verified.sessionToken, verified.expiresAt);
    // Never return sessionToken to the browser — cookie is the session.
    return {
      userId: verified.userId,
      email: verified.email,
      expiresAt: verified.expiresAt,
      returnTo: verified.returnTo,
    };
  });
