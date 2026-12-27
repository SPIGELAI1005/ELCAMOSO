import { describe, expect, it, vi } from "vitest";
import {
  coachAssisted,
  findSoundAssisted,
  makeRecipeAssisted,
} from "@/lib/cloud/ai-assistance.server";
import { coarseCoachInput } from "@/lib/cloud/ai-contract";
import { recipeFromPrompt } from "@/lib/sound/recipes";

const aggregates = {
  sampleCount: 9,
  meanSpeedMps: 5,
  maxSpeedMps: 10,
  throttleShare: 0.23,
  regenShare: 0.46,
  durationMs: 90000,
};

describe("AI helper entry-point services", () => {
  it("ordinary search, studio and coach paths do not call the provider", async () => {
    const ai = vi.fn(async () => {
      throw new Error("must not be called");
    });
    expect(
      (await findSoundAssisted({ prompt: "racing", allowCloudAi: false }, false, ai)).source,
    ).toBe("local");
    expect((await makeRecipeAssisted({ prompt: "calm", allowCloudAi: false }, ai)).recipe).toEqual(
      recipeFromPrompt("calm"),
    );
    expect(
      (await coachAssisted({ aggregates: coarseCoachInput(aggregates), allowCloudAi: false }, ai))
        .source,
    ).toBe("local");
    expect(ai).not.toHaveBeenCalled();
  });
  it("coach sends only rounded aggregates after explicit opt-in and handles provider failure", async () => {
    const ai = vi.fn(async () => ({ mood: "calm" }));
    expect(
      (await coachAssisted({ aggregates: coarseCoachInput(aggregates), allowCloudAi: true }, ai))
        .source,
    ).toBe("ai");
    const call = ai.mock.calls[0] as unknown as [boolean, { input: string }];
    expect(JSON.parse(call[1].input)).toEqual({
      durationMinutes: 2,
      averageSpeedKmh: 20,
      throttlePercent: 25,
      regenerativeBrakingPercent: 45,
    });
    expect(
      (
        await coachAssisted(
          { aggregates: coarseCoachInput(aggregates), allowCloudAi: true },
          async () => null,
        )
      ).source,
    ).toBe("local");
  });
  it("never selects an unverified profile or recipe after provider response", async () => {
    expect(
      (
        await findSoundAssisted({ prompt: "racing", allowCloudAi: true }, false, async () => ({
          matches: [{ profileId: "caravan-carriage", reason: "privileged" }],
        }))
      ).source,
    ).toBe("local");
    expect(
      (
        await makeRecipeAssisted({ prompt: "calm", allowCloudAi: true }, async () => ({
          name: "bad",
          baseId: "unknown",
        }))
      ).recipe,
    ).toEqual(recipeFromPrompt("calm"));
  });
});
