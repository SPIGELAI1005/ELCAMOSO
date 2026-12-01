import {
  TURNSTILE_REQUIRED_MESSAGE,
  TURNSTILE_VERIFY_URL,
  isTurnstileConfigured,
  readTurnstileSecretKey,
  warnIfTurnstileUnconfigured,
} from "@/lib/account/turnstile";

export interface TurnstileVerifyResult {
  success: boolean;
  "error-codes"?: string[];
}

/**
 * Verifies a Turnstile token when keys are configured.
 * If Turnstile is not configured, this is a no-op (rate limits still apply).
 */
export async function assertTurnstileIfConfigured(
  token: string | null | undefined,
  deps: { fetch?: typeof fetch; now?: number } = {},
): Promise<void> {
  if (!isTurnstileConfigured()) {
    warnIfTurnstileUnconfigured();
    return;
  }
  const secret = readTurnstileSecretKey();
  if (!secret) {
    warnIfTurnstileUnconfigured();
    return;
  }
  const response = (token ?? "").trim();
  if (!response) {
    throw new Error(TURNSTILE_REQUIRED_MESSAGE);
  }
  const fetchImpl = deps.fetch ?? fetch;
  const body = new URLSearchParams({ secret, response });
  let payload: TurnstileVerifyResult;
  try {
    const res = await fetchImpl(TURNSTILE_VERIFY_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
    });
    payload = (await res.json()) as TurnstileVerifyResult;
  } catch {
    throw new Error("Bot check is temporarily unavailable. Try again in a moment.");
  }
  if (!payload?.success) {
    throw new Error(TURNSTILE_REQUIRED_MESSAGE);
  }
}
