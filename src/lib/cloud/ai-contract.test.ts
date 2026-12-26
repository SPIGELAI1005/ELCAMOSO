import { describe, expect, it } from "vitest";
import {
  AI_PROMPT_MAX_CHARS,
  coarseCoachInput,
  parseCloudAiCoach,
  parseCloudAiPrompt,
  parseCoachSuggestion,
  parseRankedMatches,
  parseSoundRecipe,
} from "@/lib/cloud/ai-contract";
import { DEFAULT_LAYER_MIX } from "@/lib/sound/environments";
import { DEFAULT_TWEAKS } from "@/lib/drive/settings";

const aggregates = {
  sampleCount: 123,
  meanSpeedMps: 12.2,
  maxSpeedMps: 22,
  throttleShare: 0.226,
  regenShare: 0.365,
  durationMs: 135000,
};
const recipe = {
  name: "Calm",
  description: "A balanced sound",
  baseId: "racing-v10",
  tweaks: DEFAULT_TWEAKS,
  environmentId: "open",
  mix: DEFAULT_LAYER_MIX,
};

describe("optional AI boundaries", () => {
  it("requires literal opt-in and does not accept extra data or excessive prompts", () => {
    expect(parseCloudAiPrompt({ prompt: " quiet " })).toEqual({
      prompt: "quiet",
      allowCloudAi: false,
    });
    expect(parseCloudAiPrompt({ prompt: "quiet", allowCloudAi: true }).allowCloudAi).toBe(true);
    for (const raw of [
      { prompt: "quiet", allowCloudAi: "true" },
      { prompt: "quiet", coords: [1, 2] },
      { prompt: "x".repeat(AI_PROMPT_MAX_CHARS + 1) },
      { prompt: "" },
      { prompt: 123 },
    ])
      expect(() => parseCloudAiPrompt(raw)).toThrow();
  });

  it("rejects malformed, non-finite, route-bearing and unbounded aggregates", () => {
    const coarse = coarseCoachInput(aggregates);
    expect(parseCloudAiCoach({ aggregates: coarse }).allowCloudAi).toBe(false);
    for (const raw of [
      { aggregates },
      { aggregates: { ...coarse, gps: [1, 2] } },
      { aggregates: { ...coarse, averageSpeedKmh: 23 } },
      { aggregates: { ...coarse, regenerativeBrakingPercent: NaN } },
      { aggregates: { ...coarse, throttlePercent: 101 } },
      { aggregates: { ...coarse, durationMinutes: Infinity } },
      { aggregates: coarse, allowCloudAi: 1 },
      { aggregates: coarse, route: [] },
    ])
      expect(() => parseCloudAiCoach(raw)).toThrow();
  });

  it("only sends four rounded fields, not peak speed or sample count", () => {
    expect(coarseCoachInput(aggregates)).toEqual({
      durationMinutes: 2,
      averageSpeedKmh: 45,
      throttlePercent: 25,
      regenerativeBrakingPercent: 35,
    });
  });

  it("rejects unknown profiles, duplicate or unbounded model-supplied matches", () => {
    const local = [{ profileId: "a", name: "A", category: "Power", score: 1, reason: "match" }];
    expect(
      parseRankedMatches({ matches: [{ profileId: "a", reason: "Sounds good" }] }, local),
    ).toEqual([{ ...local[0], reason: "Sounds good", score: 21 }]);
    for (const matches of [
      [{ profileId: "admin-only", reason: "x" }],
      [{ profileId: "a", reason: "x".repeat(181) }],
      [
        { profileId: "a", reason: "x" },
        { profileId: "a", reason: "y" },
      ],
      [{ profileId: "a", reason: "x", extra: true }],
    ])
      expect(parseRankedMatches({ matches }, local)).toBeNull();
  });

  it("validates every recipe field and accepts only known profile/environment identifiers", () => {
    expect(parseSoundRecipe(recipe, ["racing-v10"], ["open"])).toEqual(recipe);
    for (const raw of [
      { ...recipe, baseId: "caravan-carriage" },
      { ...recipe, environmentId: "wrong" },
      { ...recipe, tweaks: { ...recipe.tweaks, pitch: 0.1 } },
      { ...recipe, tweaks: { ...recipe.tweaks, signals: "true" } },
      { ...recipe, mix: { ...recipe.mix, beds: { ...recipe.mix.beds, wet: 1.1 } } },
      { ...recipe, mix: { ...recipe.mix, body: { ...recipe.mix.body, volume: Infinity } } },
      { ...recipe, name: "x".repeat(61) },
      { ...recipe, extra: true },
    ])
      expect(parseSoundRecipe(raw, ["racing-v10"], ["open"])).toBeNull();
  });

  it("coach returns a vetted recommendation, never arbitrary driving instructions", () => {
    expect(parseCoachSuggestion({ mood: "calm" })).toContain("gentler");
    expect(parseCoachSuggestion({ mood: "accelerate harder" })).toBeNull();
    expect(parseCoachSuggestion({ mood: "full", driveAdvice: "speed up" })).toBeNull();
  });
});
