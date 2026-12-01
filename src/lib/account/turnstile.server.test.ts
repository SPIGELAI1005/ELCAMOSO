import { afterEach, describe, expect, it, vi } from "vitest";

import { TURNSTILE_REQUIRED_MESSAGE, resetTurnstileWarningForTests } from "@/lib/account/turnstile";
import { assertTurnstileIfConfigured } from "@/lib/account/turnstile.server";

describe("Turnstile verification", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    resetTurnstileWarningForTests();
  });

  it("is a no-op when keys are not configured", async () => {
    vi.stubEnv("TURNSTILE_SITE_KEY", "");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    const fetchMock = vi.fn();
    await expect(assertTurnstileIfConfigured(null, { fetch: fetchMock as unknown as typeof fetch })).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("requires a token when keys are configured", async () => {
    vi.stubEnv("TURNSTILE_SITE_KEY", "site");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret");
    await expect(assertTurnstileIfConfigured("", { fetch: vi.fn() as unknown as typeof fetch })).rejects.toThrow(
      TURNSTILE_REQUIRED_MESSAGE,
    );
  });

  it("accepts a token that siteverify approves", async () => {
    vi.stubEnv("TURNSTILE_SITE_KEY", "site");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret");
    const fetchMock = vi.fn(async () => ({
      json: async () => ({ success: true }),
    }));
    await expect(
      assertTurnstileIfConfigured("token-1", { fetch: fetchMock as unknown as typeof fetch }),
    ).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects a token that siteverify declines", async () => {
    vi.stubEnv("TURNSTILE_SITE_KEY", "site");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret");
    const fetchMock = vi.fn(async () => ({
      json: async () => ({ success: false, "error-codes": ["invalid-input-response"] }),
    }));
    await expect(
      assertTurnstileIfConfigured("bad", { fetch: fetchMock as unknown as typeof fetch }),
    ).rejects.toThrow(TURNSTILE_REQUIRED_MESSAGE);
  });
});
