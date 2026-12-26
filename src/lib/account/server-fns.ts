import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";

export const getAccountSessionFn = createServerFn({ method: "POST" })
  .inputValidator((data: { sessionToken?: string | null } = {}) => data)
  .handler(async ({ data }) => {
    const { getAccountSession, resolveSessionUserId } = await import("@/lib/account/auth-service");
    const { tryResolveRequestSessionToken } = await import("@/lib/account/session-cookies.server");
    const token = tryResolveRequestSessionToken(data.sessionToken);
    if (!token) return { authenticated: false as const, isAdmin: false as const };
    const session = await getAccountSession(token);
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
  .inputValidator((data: { returnTo?: string; ageConfirmed?: boolean; termsAccepted?: boolean; turnstileToken?: string | null }) => data)
  .handler(async ({ data }) => {
    const { beginGoogleSignIn } = await import("@/lib/account/auth-service");
    const { setGoogleOAuthPendingCookie } = await import("@/lib/account/session-cookies.server");
    const { assertTurnstileIfConfigured } = await import("@/lib/account/turnstile.server");
    await assertTurnstileIfConfigured(data.turnstileToken);
    const started = beginGoogleSignIn(data.returnTo ?? "/drive?activateTrial=1", undefined, {
      ageConfirmed: Boolean(data.ageConfirmed),
      termsAccepted: Boolean(data.termsAccepted),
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
    // The device's HttpOnly cookie takes priority over an optional legacy bearer.
    const token =
      tryResolveRequestSessionToken() ?? tryResolveRequestSessionToken(data.sessionToken);
    if (token) await signOutAccount(token);
    clearAccountSessionCookie();
    return { ok: true as const };
  });

export const getEmailOtpStatusFn = createServerFn({ method: "GET" }).handler(async () => {
  const { getEmailOtpAvailability } = await import("@/lib/account/auth-service");
  return getEmailOtpAvailability();
});

export const requestEmailOtpFn = createServerFn({ method: "POST" })
  .inputValidator((data: { email: string; returnTo?: string; clientKey?: string | null; ageConfirmed?: boolean; termsAccepted?: boolean; turnstileToken?: string | null }) => data)
  .handler(async ({ data }) => {
    const { requestEmailOtp } = await import("@/lib/account/auth-service");
    return requestEmailOtp({
      email: data.email,
      returnTo: data.returnTo ?? "/drive",
      clientKey: data.clientKey ?? null,
      ageConfirmed: Boolean(data.ageConfirmed),
      termsAccepted: Boolean(data.termsAccepted),
      turnstileToken: data.turnstileToken ?? null,
    });
  });

export const verifyEmailOtpFn = createServerFn({ method: "POST" })
  .inputValidator((data: { email: string; code: string; returnTo?: string; ageConfirmed?: boolean; termsAccepted?: boolean }) => data)
  .handler(async ({ data }) => {
    const { verifyEmailOtp } = await import("@/lib/account/auth-service");
    const { setAccountSessionCookie } = await import("@/lib/account/session-cookies.server");
    const verified = await verifyEmailOtp({
      email: data.email,
      code: data.code,
      returnTo: data.returnTo ?? "/drive",
      ageConfirmed: Boolean(data.ageConfirmed),
      termsAccepted: Boolean(data.termsAccepted),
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

export const exportAccountDataFn = createServerFn({ method: "POST" }).handler(async () => {
  const { getAccountSession, resolveSessionUserId } = await import("@/lib/account/auth-service");
  const { tryResolveRequestSessionToken } = await import("@/lib/account/session-cookies.server");
  const { exportAccountData } = await import("@/lib/account/delete-account.server");
  const token = tryResolveRequestSessionToken();
  const session = token ? await getAccountSession(token) : null;
  if (!token || !session) throw new Error("Sign in to export your data.");
  const userId = await resolveSessionUserId(session);
  return exportAccountData({ userId, email: session.email });
});

export const deleteAccountDataFn = createServerFn({ method: "POST" })
  .inputValidator((data: { confirm?: string } = {}) => data)
  .handler(async ({ data }) => {
    if (data.confirm !== "DELETE") {
      throw new Error("Type DELETE to confirm that you want to erase this account.");
    }
    const { getAccountSession, resolveSessionUserId } = await import("@/lib/account/auth-service");
    const { tryResolveRequestSessionToken, clearAccountSessionCookie } =
      await import("@/lib/account/session-cookies.server");
    const { deleteAccountData } = await import("@/lib/account/delete-account.server");
    const token = tryResolveRequestSessionToken();
    const session = token ? await getAccountSession(token) : null;
    if (!token || !session) throw new Error("Sign in to delete your data.");
    const userId = await resolveSessionUserId(session);
    const result = await deleteAccountData({ userId, sessionEmail: session.email });
    if (result.ok) clearAccountSessionCookie();
    return result;
  });
