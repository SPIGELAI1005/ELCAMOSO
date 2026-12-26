import {
  coachSchema,
  parseCoachSuggestion,
  parseRankedMatches,
  parseSoundRecipe,
  rankSchema,
  recipeSchema,
  type CloudAiCoach,
  type CloudAiPrompt,
} from "@/lib/cloud/ai-contract";
import { requestCloudAi } from "@/lib/cloud/openai.server";
import { recipeFromPrompt } from "@/lib/sound/recipes";
import { findSoundsFromPrompt } from "@/lib/sound/find-sound";
import { SOUND_PROFILES } from "@/lib/sound/profiles";
import { isAdminOnlyProfile } from "@/lib/sound/admin-only-profiles";
import { ENVIRONMENTS } from "@/lib/sound/environments";

const publicProfileIds = new Set(
  SOUND_PROFILES.filter((p) => !isAdminOnlyProfile(p.id)).map((p) => p.id),
);
const environments = ENVIRONMENTS.map((environment) => environment.id);

export async function findSoundAssisted(data: CloudAiPrompt, isAdmin = false, ai = requestCloudAi) {
  const local = findSoundsFromPrompt(data.prompt, 5, isAdmin);
  // Cloud assistance never receives user-defined or internal/admin-only profile metadata.
  const candidates = local.filter((m) => publicProfileIds.has(m.profileId));
  if (data.allowCloudAi && candidates.length) {
    const response = await ai(true, {
      name: "sound_matches",
      instructions:
        "Rank up to three supplied sound profiles by the user's sound description. Give a brief reason that describes sound only, not driving advice. Return JSON matching the schema; never add a profile or request personal information.",
      input: JSON.stringify({
        description: data.prompt,
        candidates: candidates.map(({ profileId, name, category }) => ({
          profileId,
          name,
          category,
        })),
      }),
      schema: rankSchema(candidates.map((m) => m.profileId)),
    });
    const matches = parseRankedMatches(response, candidates);
    if (matches) return { matches, source: "ai" as const };
  }
  return { matches: local.slice(0, 3), source: "local" as const };
}

export async function makeRecipeAssisted(data: CloudAiPrompt, ai = requestCloudAi) {
  const local = recipeFromPrompt(data.prompt);
  if (data.allowCloudAi) {
    const profileIds = Array.from(
      new Set([local.baseId, ...findSoundsFromPrompt(data.prompt, 5).map((m) => m.profileId)]),
    ).filter((id) => publicProfileIds.has(id));
    if (profileIds.length) {
      const result = await ai(true, {
        name: "studio_sound_recipe",
        instructions:
          "Create a sound design parameter recipe from the short description; do not generate or copy music. Use the supplied base profiles and environment ids. Name at most 60 characters; description at most 200; pitch 0.5–2, brightness 0.4–2, grit, texture, rhythm, character, layer volume and tone 0–2, wet 0–1, signals boolean. Avoid dangerous driving suggestions. Return only matching JSON.",
        input: JSON.stringify({ description: data.prompt, profileIds, environments }),
        schema: recipeSchema(profileIds, environments),
      });
      const recipe = parseSoundRecipe(result, profileIds, environments);
      if (recipe) return { recipe, source: "ai" as const };
    }
  }
  return { recipe: local, source: "local" as const };
}

export async function coachAssisted(data: CloudAiCoach, ai = requestCloudAi) {
  if (data.allowCloudAi) {
    const result = await ai(true, {
      name: "sound_coach_mood",
      instructions:
        "Recommend only a sound mood for the next drive from coarse aggregates. Do not evaluate driving behavior, reward acceleration, request personal data or give driving instructions. Choose calm, balanced or full and return matching JSON.",
      input: JSON.stringify(data.aggregates),
      schema: coachSchema,
    });
    const suggestion = parseCoachSuggestion(result);
    if (suggestion) return { suggestion, source: "ai" as const };
  }
  return { suggestion: null, source: "local" as const };
}
