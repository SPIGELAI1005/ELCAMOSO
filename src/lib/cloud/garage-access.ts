import { readCloud, upsertCloud, type CloudDocument } from "@/lib/cloud/store";

/**
 * Garage documents are keyed by the signed-in user. The client-supplied
 * accountId is ignored so one visitor cannot read or overwrite another's garage.
 */
export function garageAccountIdFromSession(
  sessionUserId: string | null | undefined,
): string | null {
  if (!sessionUserId) return null;
  return sessionUserId;
}

export function loadGarageBoundToSession(
  sessionUserId: string | null | undefined,
  _clientAccountId?: string,
): CloudDocument | null {
  const accountId = garageAccountIdFromSession(sessionUserId);
  if (!accountId) return null;
  return readCloud(accountId);
}

export function syncGarageBoundToSession(
  sessionUserId: string | null | undefined,
  doc: CloudDocument,
): CloudDocument | null {
  const accountId = garageAccountIdFromSession(sessionUserId);
  if (!accountId) return null;
  return upsertCloud({ ...doc, accountId });
}
