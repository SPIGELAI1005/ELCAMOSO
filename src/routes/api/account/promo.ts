import { createHash } from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";

import { assertWindowedRateLimit } from "@/lib/account/rate-limit-store.server";

import { getAccountSession } from "@/lib/account/auth-service";
import { AccountsError, hasAccountsDb, redeemPromo } from "@/lib/accounts/accounts.server";
import { jsonResponse, readAccountSessionToken } from "@/lib/billing/checkout-http";

export const Route = createFileRoute("/api/account/promo")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const token = readAccountSessionToken(request);
        const session = token ? await getAccountSession(token) : null;
        if (!session) return jsonResponse({ error: "Sign in to redeem codes" }, 401);
        if (!hasAccountsDb()) return jsonResponse({ error: "Codes are not available yet" }, 503);
        try {
          await assertWindowedRateLimit({
            scope: "promo-redeem",
            keyHash: createHash("sha256").update(session.userId).digest("hex").slice(0, 32),
            max: 10,
            windowMs: 10 * 60_000,
            message: "Too many attempts, try later",
          });
        } catch (error) {
          if (error instanceof Error && /too many attempts/i.test(error.message)) {
            return jsonResponse({ error: error.message }, 429);
          }
          throw error;
        }
        const b = (await request.json().catch(() => null)) as { code?: string } | null;
        try {
          const r = await redeemPromo(session.userId, String(b?.code ?? ""));
          return jsonResponse({ ok: true, ...r });
        } catch (e) {
          if (e instanceof AccountsError) return jsonResponse({ error: e.message }, e.status);
          console.error("[promo]", e instanceof Error ? e.message : e);
          return jsonResponse({ error: "Could not redeem right now" }, 500);
        }
      },
    },
  },
});
