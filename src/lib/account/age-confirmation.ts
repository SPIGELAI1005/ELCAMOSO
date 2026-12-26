import { resolveUserIdForEmail } from "@/lib/account/session-store";
import { resolveDurableUserIdForEmail } from "@/lib/billing/durable-state.server";

export const AGE_CONFIRMATION_REQUIRED_MESSAGE =
  "Please confirm that you are at least 16 years old.";

export const TERMS_ACCEPTANCE_REQUIRED_MESSAGE =
  "Please accept the Terms of Use and Privacy Policy.";

export function isAgeConfirmed(value: unknown): boolean {
  return value === true;
}

export function isTermsAccepted(value: unknown): boolean {
  return value === true;
}

export async function accountExistsForEmail(email: string): Promise<boolean> {
  // The durable account is authoritative in production. A stale local alias after
  // account deletion must not exempt a brand-new signup from consent.
  if (!process.env["DATABASE_URL"]) return Boolean(resolveUserIdForEmail(email));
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

/** Existing accounts may sign in without a new acceptance. New accounts must accept. */
export async function assertTermsAcceptedForNewAccount(
  email: string,
  accepted: boolean,
): Promise<void> {
  if (await accountExistsForEmail(email)) return;
  if (!accepted) {
    throw new Error(TERMS_ACCEPTANCE_REQUIRED_MESSAGE);
  }
}

export async function assertSignupConsentsForNewAccount(
  email: string,
  consents: { ageConfirmed?: boolean; termsAccepted?: boolean },
): Promise<void> {
  await assertAgeConfirmedForNewAccount(email, Boolean(consents.ageConfirmed));
  await assertTermsAcceptedForNewAccount(email, Boolean(consents.termsAccepted));
}
