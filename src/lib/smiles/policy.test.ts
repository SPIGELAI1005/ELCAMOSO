import { describe, expect, it } from "vitest";
import { isRecentJourney, isRewardEligibleJourney } from "./policy";

describe("Smiles reward eligibility bounds", () => {
  it("allows ordinary journeys; rejects invalid, missing, or implausible summaries", () => {
    expect(isRewardEligibleJourney(1000, 120_000, 110_000)).toBe(true);
    expect(isRewardEligibleJourney(15000, 1_200_000, 1_100_000)).toBe(true);
    expect(isRewardEligibleJourney(900, 120_000, 110_000)).toBe(false);
    expect(isRewardEligibleJourney(1000, 30_000, 30_000)).toBe(false);
    expect(isRewardEligibleJourney(50000, 60_000, 60_000)).toBe(false);
    expect(isRewardEligibleJourney(5000, 300_000, undefined)).toBe(false);
    expect(isRewardEligibleJourney(5000, 300_000, Infinity)).toBe(false);
    expect(isRewardEligibleJourney(5000, 300_000, 400_000)).toBe(false);
    expect(isRewardEligibleJourney(NaN, 300_000, 200_000)).toBe(false);
  });
  it("limits a completion to recently finished trips with small clock-skew tolerance", () => {
    const now = 1_800_000_000_000;
    expect(isRecentJourney(now, now)).toBe(true);
    expect(isRecentJourney(now - 30 * 60_000, now)).toBe(true);
    expect(isRecentJourney(now - 24 * 60 * 60_000, now)).toBe(false);
    expect(isRecentJourney(now + 3 * 60_000, now)).toBe(false);
    expect(isRecentJourney(undefined, now)).toBe(false);
  });
});
