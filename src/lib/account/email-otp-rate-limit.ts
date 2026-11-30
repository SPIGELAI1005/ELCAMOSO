import { createHash } from "node:crypto";

import {
  loadRateLimit,
  resetRateLimitStoreForTests,
  saveRateLimit,
  type RateLimitRecord,
} from "@/lib/account/rate-limit-store.server";

/** Server-side abuse controls — a disabled resend button alone is insufficient. */

export const EMAIL_OTP_RESEND_COOLDOWN_MS = 60_000;
export const EMAIL_OTP_SEND_WINDOW_MS = 60 * 60 * 1000;
export const EMAIL_OTP_MAX_SENDS_PER_WINDOW = 5;
export const EMAIL_OTP_VERIFY_WINDOW_MS = 15 * 60 * 1000;
export const EMAIL_OTP_MAX_VERIFY_ATTEMPTS = 8;

const SEND_SCOPE = "email-otp-send";
const SEND_IP_SCOPE = "email-otp-send-ip";
const VERIFY_SCOPE = "email-otp-verify";

export function resetEmailOtpRateLimitsForTests(): void {
  resetRateLimitStoreForTests();
}

export function hashEmailForRateLimit(email: string): string {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 32);
}

function prune(timestamps: number[], now: number, windowMs: number): number[] {
  return timestamps.filter((t) => now - t < windowMs);
}

function touchSend(
  rec: RateLimitRecord,
  now: number,
): { allowed: boolean; retryAfterMs: number } {
  rec.events = prune(rec.events, now, EMAIL_OTP_SEND_WINDOW_MS);
  const lastSentAt = rec.lastAt ?? 0;
  const sinceLast = now - lastSentAt;
  if (lastSentAt > 0 && sinceLast < EMAIL_OTP_RESEND_COOLDOWN_MS) {
    return { allowed: false, retryAfterMs: EMAIL_OTP_RESEND_COOLDOWN_MS - sinceLast };
  }
  if (rec.events.length >= EMAIL_OTP_MAX_SENDS_PER_WINDOW) {
    const oldest = rec.events[0] ?? now;
    return { allowed: false, retryAfterMs: Math.max(1000, EMAIL_OTP_SEND_WINDOW_MS - (now - oldest)) };
  }
  rec.events.push(now);
  rec.lastAt = now;
  return { allowed: true, retryAfterMs: 0 };
}

function rollbackSend(rec: RateLimitRecord): void {
  rec.events.pop();
  rec.lastAt = rec.events[rec.events.length - 1] ?? null;
}

export async function assertEmailOtpSendAllowed(input: {
  email: string;
  clientKey?: string | null | undefined;
  now?: number | undefined;
}): Promise<{ ok: true } | { ok: false; retryAfterMs: number; code: "rate_limited" }> {
  const now = input.now ?? Date.now();
  const emailKey = hashEmailForRateLimit(input.email);
  const emailRec = await loadRateLimit(SEND_SCOPE, emailKey);
  const emailResult = touchSend(emailRec, now);
  if (!emailResult.allowed) {
    return { ok: false, retryAfterMs: emailResult.retryAfterMs, code: "rate_limited" };
  }
  const ip = input.clientKey?.trim();
  if (ip) {
    const ipKey = hashEmailForRateLimit(`ip:${ip}`);
    const ipRec = await loadRateLimit(SEND_IP_SCOPE, ipKey);
    const ipResult = touchSend(ipRec, now);
    if (!ipResult.allowed) {
      rollbackSend(emailRec);
      await saveRateLimit(SEND_SCOPE, emailKey, emailRec);
      return { ok: false, retryAfterMs: ipResult.retryAfterMs, code: "rate_limited" };
    }
    await saveRateLimit(SEND_IP_SCOPE, ipKey, ipRec);
  }
  await saveRateLimit(SEND_SCOPE, emailKey, emailRec);
  return { ok: true };
}

export async function assertEmailOtpVerifyAllowed(input: {
  email: string;
  now?: number;
}): Promise<{ ok: true } | { ok: false; retryAfterMs: number; code: "rate_limited" }> {
  const now = input.now ?? Date.now();
  const key = hashEmailForRateLimit(input.email);
  const rec = await loadRateLimit(VERIFY_SCOPE, key);
  if ((rec.lockedUntil ?? 0) > now) {
    return { ok: false, retryAfterMs: (rec.lockedUntil ?? 0) - now, code: "rate_limited" };
  }
  rec.events = prune(rec.events, now, EMAIL_OTP_VERIFY_WINDOW_MS);
  if (rec.events.length >= EMAIL_OTP_MAX_VERIFY_ATTEMPTS) {
    rec.lockedUntil = now + EMAIL_OTP_RESEND_COOLDOWN_MS;
    await saveRateLimit(VERIFY_SCOPE, key, rec);
    return { ok: false, retryAfterMs: EMAIL_OTP_RESEND_COOLDOWN_MS, code: "rate_limited" };
  }
  await saveRateLimit(VERIFY_SCOPE, key, rec);
  return { ok: true };
}

export async function recordEmailOtpVerifyFailure(email: string, now = Date.now()): Promise<void> {
  const key = hashEmailForRateLimit(email);
  const rec = await loadRateLimit(VERIFY_SCOPE, key);
  rec.events = prune(rec.events, now, EMAIL_OTP_VERIFY_WINDOW_MS);
  rec.events.push(now);
  if (rec.events.length >= EMAIL_OTP_MAX_VERIFY_ATTEMPTS) {
    rec.lockedUntil = now + EMAIL_OTP_RESEND_COOLDOWN_MS;
  }
  rec.lastAt = now;
  await saveRateLimit(VERIFY_SCOPE, key, rec);
}

export async function clearEmailOtpVerifyFailures(email: string): Promise<void> {
  const key = hashEmailForRateLimit(email);
  await saveRateLimit(VERIFY_SCOPE, key, { events: [], lastAt: null, lockedUntil: null });
}

export function secondsRemaining(retryAfterMs: number): number {
  return Math.max(1, Math.ceil(retryAfterMs / 1000));
}

