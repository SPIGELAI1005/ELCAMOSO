import { requireAccountSession } from "@/lib/account/auth-service";
import { resolveRequestSessionToken } from "@/lib/account/session-request";

/**
 * Server-side guard for authenticated mutations.
 * Prefer resolving the HttpOnly cookie in the caller via `session-cookies.server`
 * and passing the ticket explicitly when available.
 */
export async function resolveAuthenticatedUserId(sessionToken?: string | null): Promise<string> {
  const token = resolveRequestSessionToken(sessionToken);
  return (await requireAccountSession(token)).userId;
}
