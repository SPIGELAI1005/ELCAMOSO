/** Smiles celebrates an ordinary completed journey, not driving performance.
 * Browser motion summaries are claims; these bounds reject obvious invalid input
 * but do not establish that a vehicle moved. Financial-like awards are separately
 * limited by the authenticated server ledger.
 */
export const SMILES_MIN_DISTANCE_M = 1000;
export const SMILES_MIN_DURATION_MS = 60_000;
export const JOURNEY_SMILES = 60;
const MAX_DURATION_MS = 24 * 60 * 60_000;
const MAX_DISTANCE_M = 2_000_000;
const MAX_AVERAGE_KMH = 250;

export function isRewardEligibleJourney(
  distanceM: unknown,
  durationMs: unknown,
  movingMs: unknown,
): boolean {
  if (
    typeof distanceM !== "number" ||
    typeof durationMs !== "number" ||
    typeof movingMs !== "number" ||
    ![distanceM, durationMs, movingMs].every(Number.isFinite)
  )
    return false;
  return (
    distanceM >= SMILES_MIN_DISTANCE_M &&
    distanceM <= MAX_DISTANCE_M &&
    durationMs >= SMILES_MIN_DURATION_MS &&
    durationMs <= MAX_DURATION_MS &&
    movingMs >= SMILES_MIN_DURATION_MS &&
    movingMs <= durationMs + 1_000 &&
    (distanceM * 3600) / movingMs <= MAX_AVERAGE_KMH
  );
}

/** A recent completion only; an old saved card is a memory, not a new award.
 * Uses server time for the award day. A small allowance covers client clock drift.
 */
export function isRecentJourney(completedAt: unknown, now: number): boolean {
  return (
    typeof completedAt === "number" &&
    Number.isFinite(completedAt) &&
    completedAt <= now + 2 * 60_000 &&
    completedAt >= now - 60 * 60_000
  );
}
