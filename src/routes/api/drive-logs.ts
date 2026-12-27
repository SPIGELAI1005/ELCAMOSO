import { createHash } from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";

import { getAccountSession } from "@/lib/account/auth-service";
import { assertWindowedRateLimit } from "@/lib/account/rate-limit-store.server";
import { readAccountSessionToken } from "@/lib/billing/checkout-http";
import { driveLogUploadConfigured, handleDriveLogUpload } from "@/lib/drive-recorder/upload.server";

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

export const Route = createFileRoute("/api/drive-logs")({
  server: {
    handlers: {
      GET: async () => jsonResponse({ uploadAvailable: driveLogUploadConfigured() }),
      POST: async ({ request }) => {
        const token = readAccountSessionToken(request);
        const session = token ? await getAccountSession(token) : null;
        if (!session) {
          return jsonResponse({ error: "Sign in to upload drive logs." }, 401);
        }
        try {
          await assertWindowedRateLimit({
            scope: "drive-logs",
            keyHash: createHash("sha256").update(session.userId).digest("hex").slice(0, 32),
            max: 20,
            windowMs: 60 * 60 * 1000,
            message: "Too many drive log uploads. Try again later.",
          });
        } catch (error) {
          if (error instanceof Error && /too many drive log/i.test(error.message)) {
            return jsonResponse({ error: error.message }, 429);
          }
          throw error;
        }
        const result = await handleDriveLogUpload(request);
        return result.ok
          ? jsonResponse(result)
          : jsonResponse({ error: result.error }, result.status);
      },
    },
  },
});
