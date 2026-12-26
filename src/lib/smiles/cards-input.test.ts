import { describe, expect, it } from "vitest";
import { validateCardInput } from "./cards-input";
import type { SmilesCardInput } from "./cards";

const raw = () =>
  ({
    journeyId: "journey-1",
    profileId: "racing-v10",
    profileName: "Racing V10",
    score: 100,
    distanceKm: 5,
    result: {
      score: 90000,
      launches: 9999,
      latitude: 42,
      location: { gps: [1, 2] },
      fuel: { quip: "untrusted", extras: { route: ["private"] } },
    },
    durationMs: 180_000,
    movingMs: 170_000,
    completedAt: Date.now(),
  }) as unknown as SmilesCardInput & { durationMs: number; movingMs: number; completedAt: number };

describe("Smiles card payload boundary", () => {
  it("ignores forged scores and strips unknown/nested motion data", () => {
    const clean = validateCardInput(raw());
    expect(clean.score).toBe(60);
    expect(clean.result.score).toBe(60);
    expect(clean.result.launches).toBe(1000);
    expect(clean.result.fuel.quip).not.toBe("untrusted");
    expect(JSON.stringify(clean.result)).not.toMatch(/latitude|location|route|private/);
  });
  it("does not grant a non-finite, incomplete, or implausible card a score", () => {
    expect(() => validateCardInput({ ...raw(), distanceKm: Infinity })).toThrow("Bad card");
    expect(validateCardInput({ ...raw(), movingMs: 0 }).score).toBe(0);
    expect(validateCardInput({ ...raw(), durationMs: 30_000 }).score).toBe(0);
    expect(validateCardInput({ ...raw(), movingMs: Infinity }).score).toBe(0);
  });
});
