import type { SmilesCardInput } from "./cards";
import { fuelFor } from "./fuels";
import { isRewardEligibleJourney, JOURNEY_SMILES } from "./policy";
import type { SmilesResult } from "./smiles";

/** Copy only documented card aggregate fields. Never persist arbitrary JSON or
 * raw motion traces, and never trust a client-supplied score for redemption.
 */
export function validateCardInput(
  data: SmilesCardInput & {
    durationMs?: number | undefined;
    movingMs?: number | undefined;
    completedAt?: number | undefined;
  },
) {
  if (
    !data ||
    typeof data.journeyId !== "string" ||
    !data.journeyId.trim() ||
    data.journeyId.length > 120 ||
    typeof data.profileId !== "string" ||
    !data.profileId.trim() ||
    data.profileId.length > 80 ||
    typeof data.profileName !== "string" ||
    data.profileName.length > 120 ||
    typeof data.distanceKm !== "number" ||
    !Number.isFinite(data.distanceKm) ||
    data.distanceKm < 0 ||
    data.distanceKm > 2000 ||
    !data.result ||
    typeof data.result !== "object" ||
    Array.isArray(data.result) ||
    JSON.stringify(data.result).length > 8000
  )
    throw new Error("Bad card");
  const bounded = (n: unknown, min = 0, max = 10_000_000) =>
    typeof n === "number" && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
  const optional = (n: unknown, max: number) =>
    typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= max ? n : undefined;
  const durationMs = optional(data.durationMs, 86_400_000);
  const movingMs = optional(data.movingMs, 86_401_000);
  const completedAt = optional(data.completedAt, Number.MAX_SAFE_INTEGER);
  const score = isRewardEligibleJourney(data.distanceKm * 1000, durationMs, movingMs)
    ? JOURNEY_SMILES
    : 0;
  const r = data.result;
  const result: SmilesResult = {
    distanceKm: data.distanceKm,
    hasFuel: true,
    fuel: fuelFor(data.profileId),
    amount: bounded(r.amount),
    launches: bounded(r.launches, 0, 1000),
    nearRedlineSec: r.nearRedlineSec == null ? null : bounded(r.nearRedlineSec, 0, 86400),
    raceModeSec: r.raceModeSec == null ? null : bounded(r.raceModeSec, 0, 86400),
    hardShare: bounded(r.hardShare, 0, 1),
    score,
    enjoyPts: score,
    smilesPerMile: data.distanceKm > 0.05 ? score / (data.distanceKm / 1.609344) : 0,
    litres: bounded(r.litres),
    lPer100: bounded(r.lPer100),
    fuelCost: bounded(r.fuelCost),
    evKwh: bounded(r.evKwh),
    evCost: bounded(r.evCost),
    saved: bounded(r.saved, -10_000_000),
    co2Kg: bounded(r.co2Kg),
    fullMetrics: Boolean(r.fullMetrics),
  };
  return {
    journeyId: data.journeyId,
    profileId: data.profileId,
    profileName: String(data.profileName).slice(0, 80),
    score,
    distanceKm: data.distanceKm,
    result,
    durationMs,
    movingMs,
    completedAt,
  };
}
