import type { TraceAggregates } from "@/lib/drive/traces";
import type { SoundRecipe } from "@/lib/sound/recipes";
import type { SoundMatch } from "@/lib/sound/find-sound";

export const AI_PROMPT_MAX_CHARS = 500;
export const AI_RESPONSE_MAX_TOKENS = 512;

type JsonSchema = Record<string, unknown>;
export type CloudAiPrompt = { prompt: string; allowCloudAi: boolean };
export type CoarseCoachInput = ReturnType<typeof coarseCoachInput>;
export type CloudAiCoach = { aggregates: CoarseCoachInput; allowCloudAi: boolean };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function exactKeys<const K extends readonly string[]>(
  value: unknown,
  keys: K,
): value is Record<K[number], unknown> {
  return (
    isRecord(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.prototype.hasOwnProperty.call(value, key))
  );
}

function boundedText(value: unknown, max: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= max;
}

function numberIn(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

/** Do not forward arbitrary fields or accept truthy strings as consent. */
export function parseCloudAiPrompt(raw: unknown): CloudAiPrompt {
  if (
    !isRecord(raw) ||
    !boundedText(raw["prompt"], AI_PROMPT_MAX_CHARS) ||
    !Object.keys(raw).every((key) => key === "prompt" || key === "allowCloudAi") ||
    (raw["allowCloudAi"] !== undefined && typeof raw["allowCloudAi"] !== "boolean")
  ) {
    throw new Error("Provide a short sound description.");
  }
  return { prompt: raw["prompt"].trim(), allowCloudAi: raw["allowCloudAi"] === true };
}

const COACH_FIELDS = [
  "durationMinutes",
  "averageSpeedKmh",
  "throttlePercent",
  "regenerativeBrakingPercent",
] as const;

/** Only four coarse aggregates may leave the device, including for our own server. */
export function parseCloudAiCoach(raw: unknown): CloudAiCoach {
  if (
    !isRecord(raw) ||
    !Object.keys(raw).every((key) => key === "aggregates" || key === "allowCloudAi") ||
    (raw["allowCloudAi"] !== undefined && typeof raw["allowCloudAi"] !== "boolean")
  )
    throw new Error("Invalid drive summary.");
  const a = raw["aggregates"];
  if (
    !exactKeys(a, COACH_FIELDS) ||
    !numberIn(a.durationMinutes, 0, 10080) ||
    !Number.isInteger(a.durationMinutes) ||
    !numberIn(a.averageSpeedKmh, 0, 1080) ||
    a.averageSpeedKmh % 5 !== 0 ||
    !numberIn(a.throttlePercent, 0, 100) ||
    a.throttlePercent % 5 !== 0 ||
    !numberIn(a.regenerativeBrakingPercent, 0, 100) ||
    a.regenerativeBrakingPercent % 5 !== 0
  )
    throw new Error("Invalid drive summary.");
  return {
    aggregates: {
      durationMinutes: a.durationMinutes,
      averageSpeedKmh: a.averageSpeedKmh,
      throttlePercent: a.throttlePercent,
      regenerativeBrakingPercent: a.regenerativeBrakingPercent,
    },
    allowCloudAi: raw["allowCloudAi"] === true,
  };
}

/** The model sees only rounded aggregates; no timestamps, peaks, samples or identifiers. */
export function coarseCoachInput(aggregates: TraceAggregates) {
  return {
    durationMinutes: Math.round(aggregates.durationMs / 60_000),
    averageSpeedKmh: Math.round((aggregates.meanSpeedMps * 3.6) / 5) * 5,
    throttlePercent: Math.round(aggregates.throttleShare * 20) * 5,
    regenerativeBrakingPercent: Math.round(aggregates.regenShare * 20) * 5,
  };
}

function objectSchema(properties: Record<string, JsonSchema>): JsonSchema {
  return {
    type: "object",
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  };
}

const textSchema = { type: "string" };
const numberSchema = { type: "number" };

export function rankSchema(profileIds: string[]): JsonSchema {
  return objectSchema({
    matches: {
      type: "array",
      items: objectSchema({
        profileId: { type: "string", enum: profileIds },
        reason: textSchema,
      }),
    },
  });
}

export function parseRankedMatches(raw: unknown, local: SoundMatch[]): SoundMatch[] | null {
  if (
    !exactKeys(raw, ["matches"]) ||
    !Array.isArray(raw.matches) ||
    raw.matches.length < 1 ||
    raw.matches.length > 3
  )
    return null;
  const byId = new Map(local.map((m) => [m.profileId, m]));
  const seen = new Set<string>();
  const result: SoundMatch[] = [];
  for (const row of raw.matches) {
    if (
      !exactKeys(row, ["profileId", "reason"]) ||
      typeof row.profileId !== "string" ||
      !boundedText(row.reason, 180) ||
      seen.has(row.profileId)
    )
      return null;
    const match = byId.get(row.profileId);
    if (!match) return null;
    seen.add(row.profileId);
    result.push({ ...match, reason: row.reason.trim(), score: match.score + 20 });
  }
  return result;
}

const tweaks = [
  "pitch",
  "brightness",
  "grit",
  "texture",
  "rhythm",
  "character",
  "signals",
] as const;
const layerKeys = ["body", "beds", "accents"] as const;
const layerFields = ["volume", "tone", "wet"] as const;
const layerSchema = objectSchema({ volume: numberSchema, tone: numberSchema, wet: numberSchema });

export function recipeSchema(profileIds: string[], environmentIds: string[]): JsonSchema {
  return objectSchema({
    name: textSchema,
    description: textSchema,
    baseId: { type: "string", enum: profileIds },
    tweaks: objectSchema({
      pitch: numberSchema,
      brightness: numberSchema,
      grit: numberSchema,
      texture: numberSchema,
      rhythm: numberSchema,
      character: numberSchema,
      signals: { type: "boolean" },
    }),
    environmentId: { type: "string", enum: environmentIds },
    mix: objectSchema({ body: layerSchema, beds: layerSchema, accents: layerSchema }),
  });
}

function validLayer(value: unknown) {
  return (
    exactKeys(value, layerFields) &&
    numberIn(value.volume, 0, 2) &&
    numberIn(value.tone, 0, 2) &&
    numberIn(value.wet, 0, 1)
  );
}

export function parseSoundRecipe(
  raw: unknown,
  profileIds: string[],
  environmentIds: string[],
): SoundRecipe | null {
  if (
    !exactKeys(raw, ["name", "description", "baseId", "tweaks", "environmentId", "mix"]) ||
    !boundedText(raw.name, 60) ||
    !boundedText(raw.description, 200) ||
    typeof raw.baseId !== "string" ||
    !profileIds.includes(raw.baseId) ||
    typeof raw.environmentId !== "string" ||
    !environmentIds.includes(raw.environmentId)
  )
    return null;
  const t = raw.tweaks;
  if (
    !exactKeys(t, tweaks) ||
    !numberIn(t.pitch, 0.5, 2) ||
    !numberIn(t.brightness, 0.4, 2) ||
    !numberIn(t.grit, 0, 2) ||
    !numberIn(t.texture, 0, 2) ||
    !numberIn(t.rhythm, 0, 2) ||
    !numberIn(t.character, 0, 2) ||
    typeof t.signals !== "boolean"
  )
    return null;
  if (
    !exactKeys(raw.mix, layerKeys) ||
    !layerKeys.every((key) => validLayer((raw.mix as Record<string, unknown>)[key]))
  )
    return null;
  return raw as unknown as SoundRecipe;
}

const coachSuggestions = {
  calm: "Try a gentler Sound Profile for your next drive.",
  balanced: "Keep the current Sound Profile, or try a balanced cabin sound.",
  full: "A fuller Sound Profile may suit your taste. Preview it while parked.",
} as const;

export const coachSchema = objectSchema({
  mood: { type: "string", enum: Object.keys(coachSuggestions) },
});

export function parseCoachSuggestion(raw: unknown): string | null {
  if (
    !exactKeys(raw, ["mood"]) ||
    typeof raw.mood !== "string" ||
    !Object.prototype.hasOwnProperty.call(coachSuggestions, raw.mood)
  )
    return null;
  return coachSuggestions[raw.mood as keyof typeof coachSuggestions];
}
