import { afterEach, describe, expect, it } from "vitest";

import { mintAccountSessionTicket, verifyAccountSessionTicket } from "@/lib/account/session-ticket";

function sampleSession() {
  const now = Date.now();
  return {
    token: "session-ticket-test",
    userId: "11111111-1111-4111-8111-111111111111",
    email: "driver@example.com",
    expiresAt: now + 60_000,
    createdAt: now,
  };
}

describe("account session signing secret", () => {
  const previous = { ...process.env };

  afterEach(() => {
    for (const key of [
      "ELCAMOSO_ENV",
      "NODE_ENV",
      "ELCAMOSO_ACCOUNT_SESSION_SECRET",
      "GOOGLE_CLIENT_SECRET",
    ]) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  });

  it("still uses GOOGLE_CLIENT_SECRET as a production fallback", () => {
    process.env["ELCAMOSO_ENV"] = "production";
    delete process.env["ELCAMOSO_ACCOUNT_SESSION_SECRET"];
    process.env["GOOGLE_CLIENT_SECRET"] = "google-client-secret-value";
    const ticket = mintAccountSessionTicket(sampleSession());
    expect(verifyAccountSessionTicket(ticket)?.email).toBe("driver@example.com");
  });

  it("refuses the hardcoded development secret in production", () => {
    process.env["ELCAMOSO_ENV"] = "production";
    delete process.env["ELCAMOSO_ACCOUNT_SESSION_SECRET"];
    delete process.env["GOOGLE_CLIENT_SECRET"];
    expect(() => mintAccountSessionTicket(sampleSession())).toThrow(/not configured/i);
  });
});
