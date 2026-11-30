import { resolveUserIdForEmail } from "@/lib/account/session-store";
import { resolveDurableUserIdForEmail } from "@/lib/billing/durable-state.server";

export const AGE_CONFIRMATION_REQUIRED_MESSAGE =
  "Please confirm that you are at least 16 years old.";

export function isAgeConfirmed(value: unknown): boolean {
  return value === true;
}

export async function accountExistsForEmail(email: string): Promise<boolean> {
  if (resolveUserIdForEmail(email)) return true;
  if (!process.env["DATABASE_URL"]) return false;
  try {
    const existing = await resolveDurableUserIdForEmail(email);
    return Boolean(existing);
  } catch {
    return false;
  }
}

/** Existing accounts may sign in without a new confirmation. New accounts must confirm. */
export async function assertAgeConfirmedForNewAccount(
  email: string,
  confirmed: boolean,
): Promise<void> {
  if (await accountExistsForEmail(email)) return;
  if (!confirmed) {
    throw new Error(AGE_CONFIRMATION_REQUIRED_MESSAGE);
  }
}
