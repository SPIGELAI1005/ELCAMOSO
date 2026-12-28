import { clearMemoryLabels } from "@/lib/journey/memories";
import { clearCabinSetups } from "@/lib/drive/cabin-setups";
import { clearRecentSounds } from "@/lib/sound/discovery";
import { browserDefaultUnits } from "@/lib/drive/speed-units";
import { DEFAULT_PROFILE_ID, getProfile, SOUND_PROFILES } from "@/lib/sound/profiles";
import type { SoundProfile } from "@/lib/sound/profiles";
import { applyResolvedAccess } from "@/lib/sound/profile-access";
import {
  DEFAULT_ENVIRONMENT_ID,
  ENVIRONMENTS,
  getEnvironment,
  normalizeMix,
  type LayerMix,
} from "@/lib/sound/environments";
import {
  DEFAULT_CABIN_EQ,
  DEFAULT_SHIFT_FEEL,
  type CabinEq,
  type ShiftFeel,
} from "@/lib/drive/types-extra";
import type { AutoRule, AutoRulesMode, ProfileRule } from "@/lib/drive/rules";
import { DRIVE_CONTEXTS, type DriveContext } from "@/lib/drive/context";
import type { Locale, Units } from "@/lib/i18n";
import {
  MAX_SNIPPET_BYTES,
  SNIPPET_TRIGGERS,
  type SnippetTrigger,
  type SoundSnippet,
} from "@/lib/sound/snippets";
import type { LayerKey } from "@/lib/sound/environments";
import type { SavedFusionPreset } from "@/lib/fusion/types";
import type {
  ExperiencePreset,
  SymphonyStudioParams,
  FusionStudioParams,
} from "@/lib/studio/types";
import { DEFAULT_FUSION_PARAMS, DEFAULT_SYMPHONY_PARAMS } from "@/lib/studio/types";
import {
  defaultShiftMapPreset,
  isShiftMapPresetId,
  type ShiftMapPresetId,
} from "@/lib/powertrain/shift-presets";
import {
  DEFAULT_CALM_CABIN,
  DEFAULT_MATCH_VOLUME_TO_SPEED,
  DEFAULT_MATCH_VOLUME_TO_SPEED_INTENSITY,
  DEFAULT_NOISE_MASKING,
  sanitizeRoadLoudnessIntensity,
  type RoadLoudnessIntensity,
} from "@/lib/sound/road-cabin";

/** Per-profile fine-tuning of how motion translates into sound state. */
export interface ProfileTuning {
  /** 0.2..2 how strongly acceleration becomes throttle demand */
  throttle: number;
  /** 0.2..2 how strongly speed/rpm becomes overall intensity */
  response: number;
  /** 0..2 how strongly deceleration is heard as regeneration */
  regen: number;
}

export const DEFAULT_TUNING: ProfileTuning = { throttle: 1, response: 1, regen: 1 };

/** Per-profile balance gain so profiles sit at a comparable loudness. */
export const DEFAULT_PROFILE_GAIN = 1;

/* ------------------------------------------------------------------ studio */

/** A Studio creation: a built-in profile reshaped by a handful of dials. */
export interface StudioTweaks {
  /** 0.5..2 overall pitch of the core voice */
  pitch: number;
  /** 0.4..2 how open and bright the sound is */
  brightness: number;
  /** 0..2 texture, grit and air */
  grit: number;
  /** 0..2 level of the atmospheric beds (water, gravel, wind) */
  texture: number;
  /** 0..2 speed of the rhythmic layer (hooves, bells, chuffs) */
  rhythm: number;
  /** 0..2 detune spread and character */
  character: number;
  /** signature one-shots such as horns, laughs and whinnies */
  signals: boolean;
}

export const DEFAULT_TWEAKS: StudioTweaks = {
  pitch: 1,
  brightness: 1,
  grit: 1,
  texture: 1,
  rhythm: 1,
  character: 1,
  signals: true,
};

export interface CustomSound {
  id: string;
  name: string;
  baseId: string;
  createdAt: number;
  tweaks: StudioTweaks;
  note?: string;
  /** driving environment saved with the sound */
  environmentId?: string;
  /** per-layer mixer saved with the sound */
  mix?: LayerMix;
  /** optional cabin EQ stored with a Garage sound */
  eq?: CabinEq;
  /** groups takes of the same personality */
  familyId?: string;
  /** short label for a take, e.g. Wet / Night */
  takeLabel?: string;
  /** IF/THEN rules that only apply while this sound is active */
  rules?: ProfileRule[];
}

export interface StudioPreset {
  id: string;
  name: string;
  createdAt: number;
  tweaks: StudioTweaks;
  mix: LayerMix;
  environmentId: string;
}

/** Turns a Studio recipe into a playable profile. */
export function materializeCustom(sound: CustomSound): SoundProfile {
  const base = getProfile(sound.baseId);
  const t = { ...DEFAULT_TWEAKS, ...sound.tweaks };
  const v = base.voice;
  const scaleRhythm = <T extends { baseRate: number; rateScale: number } | undefined>(r: T) =>
    r ? { ...r, baseRate: r.baseRate * t.rhythm, rateScale: r.rateScale * t.rhythm } : undefined;

  const profile: SoundProfile = {
    ...base,
    id: sound.id,
    name: sound.name,
    category: "Garage",
    description: sound.note?.trim() ? sound.note.trim() : `A Studio sound built from ${base.name}.`,
    custom: true,
    baseId: base.id,
    createdAt: sound.createdAt,
    environmentId: getEnvironment(sound.environmentId).id,
    mix: normalizeMix(sound.mix),

    voice: {
      ...v,
      baseFrequency: v.baseFrequency * t.pitch,
      filterBase: v.filterBase * t.brightness,
      filterRange: v.filterRange * t.brightness,
      noise: Math.min(1, v.noise * t.grit),
      detune: v.detune * t.character,
      textures: (v.textures ?? []).map((tex) => ({
        ...tex,
        level: Math.min(1, tex.level * t.texture),
      })),
      signals: t.signals ? (v.signals ?? []) : [],
    },
  };
  const rhythm = scaleRhythm(v.rhythm);
  const rhythmB = scaleRhythm(v.rhythmB);
  if (rhythm) profile.voice.rhythm = rhythm;
  if (rhythmB) profile.voice.rhythmB = rhythmB;
  return applyResolvedAccess(profile);
}

/* ---------------------------------------------------------------- settings */

export interface ElcamosoSettings {
  profileId: string;
  /**
   * Master volume slider 0..1 (perceptual curve in the engine).
   * New-device default ~35%. Zero = silence. Device-local; not taken from merge imports.
   */
  volume: number;
  /** Optional output boost 0..6 dB (peak-protected). Does not override car hardware volume. */
  outputBoostDb: number;
  /**
   * Master enable for Road Noise Masking (Drive toggle + Settings heading).
   * Device-local; not taken from merge imports. Audio only applies when signed in.
   */
  noiseMasking: boolean;
  /**
   * Gently raise level and bass with speed so the sound stays clearer over road noise.
   * Device-local; not taken from merge imports. Not noise cancellation.
   */
  matchVolumeToSpeed: boolean;
  matchVolumeToSpeedIntensity: RoadLoudnessIntensity;
  /** Soft low-frequency bed that follows speed when on. Device-local. */
  calmCabin: boolean;
  /** Advanced Body character 0..1 (0.5 = authored). Settings only — not Drive cockpit. */
  bodyCharacter: number;
  /** Advanced Mechanical character 0..1 (0.5 = authored). Settings only. */
  mechanicalCharacter: number;
  demoMotion: boolean;
  /**
   * Drive output mode:
   * live | capture (silent) | live-and-capture
   */
  driveOutputMode: import("@/lib/journey-trace").DriveOutputMode;
  /** Native location sampling policy; high-detail uses more battery. */
  captureQuality: import("@/lib/motion-capture").CaptureQuality;
  safetyAcknowledged: boolean;
  onboarded: boolean;
  /** last onboarding step reached, 0..2 */
  onboardingStep: number;
  lastDriveAt: number | null;
  /** number of drives started, shown in the Garage */
  driveCount: number;
  /** calmer O ))) motion and transitions */
  reducedMotion: boolean;
  /** vibration feedback that follows throttle and regen */
  haptics: boolean;
  /** 0.4..2 device motion sensitivity from calibration */
  motionSensitivity: number;
  /** noise floor in m/s^2 measured during calibration */
  motionNoiseFloor: number;
  calibratedAt: number | null;
  tuning: Record<string, ProfileTuning>;
  /** per-profile balance gain, 0.4..1.6 */
  profileGain: Record<string, number>;
  /** Studio creations kept in the Garage */
  customSounds: CustomSound[];
  /** profile ids marked as favourites */
  favourites: string[];
  /** curated lists of profiles for quick jumps */
  playlists: Playlist[];
  /** recorded or uploaded snippets mapped to driving states */
  snippets: SoundSnippet[];
  /** driving environment used for audition, demo and drive */
  environmentId: string;
  /** global per-layer mixer applied to built-in profiles */
  layerMix: LayerMix;
  /** cabin EQ after the layer mix */
  cabinEq: CabinEq;
  /** gear-change feel for virtual-transmission profiles */
  shiftFeel: ShiftFeel;
  /**
   * Artistic virtual shift-map preset (Prompt 03).
   * Default is City only when VITE_CITY_SHIFT_PRESET / ELCAMOSO_CITY_SHIFT_PRESET is on;
   * otherwise legacy Road Feel maps. Selectable in Settings regardless.
   */
  shiftMapPreset: ShiftMapPresetId;
  /**
   * Playful Drive Shift Persona moods per profile id (Rocket Accel, 1985, Nice List…).
   * Virtual-transmission cars keep using shiftMapPreset instead.
   */
  driveMoodByProfile: Record<string, string>;
  autoRules: AutoRule[];
  /** @deprecated migrated into autoRulesMode */
  autoRulesEnabled: boolean;
  /** off = ignore rules; suggest = quiet pill; auto = switch with Hold override */
  autoRulesMode: AutoRulesMode;
  /** 0..250 ms motion lookahead for Bluetooth sync */
  latencyCompMs: number;
  /** profile IF/THEN rules for built-in Sound Profiles */
  profileRules: Record<string, ProfileRule[]>;
  studioPresets: StudioPreset[];
  language: Locale;
  units: Units;
  /** Boat/aircraft/spacecraft profiles display knots (default on). */
  knotsForNautical: boolean;
  updatedAt: number;
  cloudEnabled: boolean;
  cloudAccountId: string | null;
  /** Server-issued account UUID for Dynamic Drive trial and billing. */
  accountUserId: string | null;
  /** Http-equivalent session token validated server-side for account actions. */
  accountSessionToken: string | null;
  accountEmail: string | null;
  /** User explicitly activated the Dynamic Drive preview trial. */
  dynamicDriveTrialActivated: boolean;
  /** Trial converted to paid plan - trial bridge stops accounting. */
  dynamicDriveTrialConverted: boolean;
  includeDriveHistory: boolean;
  /** opt-in, no motion or location */
  analyticsEnabled: boolean;
  /** show the diagnostics panel in Settings */
  devPanel: boolean;
  /** Live Drive overlay: motion, fusion, powertrain, audio and network diagnostics */
  debugDriveDiagnostics: boolean;
  /** Use Dynamic Drive powertrain + layered audio (Legacy Mode when off) */
  dynamicDrive: boolean;
  /** Opt-in Tesla Fleet Telemetry adapter (server bridge required; default off). */
  teslaFleetTelemetry: boolean;
  /** Anonymous id for server-side Tesla token bucket (not a secret). */
  teslaLinkId: string | null;
  /** Selected vehicle VIN for display / future telemetry (not a secret). */
  teslaVehicleVin: string | null;
  teslaLinkedAt: number | null;
  /** Garage Experiences: Symphony / World / Fusion favorites */
  experienceFavourites: string[];
  /** User-saved Fusion blends */
  savedFusionPresets: SavedFusionPreset[];
  /** Studio 2.0 Experience Presets (Sound / Symphony / Fusion) */
  experiencePresets: ExperiencePreset[];
}

export interface PlaylistSegment {
  profileId: string;
  /** minutes on this Sound Profile before crossfade */
  minutes: number;
}

/** A curated set of profiles you can step through while driving. */
export interface Playlist {
  id: string;
  name: string;
  profileIds: string[];
  /** optional timed trip segments; when set, Drive crossfades by the clock */
  segments?: PlaylistSegment[];
  createdAt: number;
}

const KEY = "elcamoso.settings";

export const DEFAULT_SETTINGS: ElcamosoSettings = {
  profileId: DEFAULT_PROFILE_ID,
  volume: 0.35,
  outputBoostDb: 0,
  noiseMasking: DEFAULT_NOISE_MASKING,
  matchVolumeToSpeed: DEFAULT_MATCH_VOLUME_TO_SPEED,
  matchVolumeToSpeedIntensity: DEFAULT_MATCH_VOLUME_TO_SPEED_INTENSITY,
  calmCabin: DEFAULT_CALM_CABIN,
  bodyCharacter: 0.5,
  mechanicalCharacter: 0.5,
  demoMotion: false,
  driveOutputMode: "live",
  captureQuality: "balanced",
  safetyAcknowledged: false,
  onboarded: false,
  onboardingStep: 0,
  lastDriveAt: null,
  driveCount: 0,
  reducedMotion: false,
  haptics: false,
  motionSensitivity: 1,
  motionNoiseFloor: 0,
  calibratedAt: null,
  tuning: {},
  profileGain: {},
  customSounds: [],
  favourites: [],
  playlists: [],
  snippets: [],
  environmentId: DEFAULT_ENVIRONMENT_ID,
  layerMix: normalizeMix(undefined),
  cabinEq: DEFAULT_CABIN_EQ,
  shiftFeel: DEFAULT_SHIFT_FEEL,
  // New users: Racing V10 + Race mode. Stored settings keep their own mode.
  shiftMapPreset: "race",
  driveMoodByProfile: {},
  autoRules: [],
  autoRulesEnabled: false,
  autoRulesMode: "off",
  latencyCompMs: 0,
  profileRules: {},
  studioPresets: [],
  language: "en",
  units: "metric",
  knotsForNautical: true,
  updatedAt: 0,
  cloudEnabled: false,
  cloudAccountId: null,
  accountUserId: null,
  accountSessionToken: null,
  accountEmail: null,
  dynamicDriveTrialActivated: false,
  dynamicDriveTrialConverted: false,
  includeDriveHistory: false,
  analyticsEnabled: false,
  devPanel: false,
  debugDriveDiagnostics: false,
  /** Default on - SessionBridge still ANDs with Drive+ entitlement / trial. */
  dynamicDrive: true,
  teslaFleetTelemetry: false,
  teslaLinkId: null,
  teslaVehicleVin: null,
  teslaLinkedAt: null,
  experienceFavourites: [],
  savedFusionPresets: [],
  experiencePresets: [],
};

export function getTuning(settings: ElcamosoSettings, profileId: string): ProfileTuning {
  return { ...DEFAULT_TUNING, ...(settings.tuning?.[profileId] ?? {}) };
}

export function getProfileGain(settings: ElcamosoSettings, profileId: string): number {
  const value = settings.profileGain?.[profileId];
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(1.6, Math.max(0.4, value))
    : DEFAULT_PROFILE_GAIN;
}

/* ------------------------------------------------------- validation layer */

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const num = (v: unknown, fallback: number, min: number, max: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

const bool = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);

const str = (v: unknown, fallback: string) => (typeof v === "string" && v.trim() ? v : fallback);

function sanitizeTweaks(v: unknown): StudioTweaks {
  const r = isRecord(v) ? v : {};
  return {
    pitch: num(r["pitch"], 1, 0.5, 2),
    brightness: num(r["brightness"], 1, 0.4, 2),
    grit: num(r["grit"], 1, 0, 2),
    texture: num(r["texture"], 1, 0, 2),
    rhythm: num(r["rhythm"], 1, 0, 2),
    character: num(r["character"], 1, 0, 2),
    signals: bool(r["signals"], true),
  };
}

function sanitizeCustomSounds(v: unknown): CustomSound[] {
  if (!Array.isArray(v)) return [];
  const baseIds = new Set(SOUND_PROFILES.map((p) => p.id));
  const seen = new Set<string>();
  const out: CustomSound[] = [];
  for (const item of v) {
    if (!isRecord(item)) continue;
    const id = str(item["id"], "");
    const baseId = str(item["baseId"], DEFAULT_PROFILE_ID);
    if (!id || seen.has(id) || !baseIds.has(baseId)) continue;
    seen.add(id);
    out.push({
      id,
      name: str(item["name"], "Untitled sound").slice(0, 40),
      baseId,
      createdAt: num(item["createdAt"], Date.now(), 0, Number.MAX_SAFE_INTEGER),
      tweaks: sanitizeTweaks(item["tweaks"]),
      note: typeof item["note"] === "string" ? item["note"].slice(0, 160) : "",
      environmentId: getEnvironment(
        typeof item["environmentId"] === "string" ? item["environmentId"] : null,
      ).id,
      mix: normalizeMix(item["mix"]),
      eq: sanitizeCabinEq(item["eq"]),
      ...(typeof item["familyId"] === "string" && item["familyId"]
        ? { familyId: item["familyId"].slice(0, 40) }
        : {}),
      ...(typeof item["takeLabel"] === "string" && item["takeLabel"]
        ? { takeLabel: item["takeLabel"].slice(0, 24) }
        : {}),
      rules: sanitizeProfileRules(item["rules"]),
    });
    if (out.length >= 60) break;
  }
  return out;
}

function sanitizePlaylists(v: unknown, knownIds: Set<string>): Playlist[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  const out: Playlist[] = [];
  for (const item of v) {
    if (!isRecord(item)) continue;
    const id = str(item["id"], "");
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const profileIds = Array.isArray(item["profileIds"])
      ? Array.from(
          new Set(
            item["profileIds"].filter((p): p is string => typeof p === "string" && knownIds.has(p)),
          ),
        ).slice(0, 40)
      : [];
    const segments = sanitizePlaylistSegments(item["segments"], knownIds);
    out.push({
      id,
      name: str(item["name"], "Untitled list").slice(0, 40),
      profileIds: segments.length
        ? Array.from(new Set([...segments.map((s) => s.profileId), ...profileIds])).slice(0, 40)
        : profileIds,
      ...(segments.length ? { segments } : {}),
      createdAt: num(item["createdAt"], Date.now(), 0, Number.MAX_SAFE_INTEGER),
    });
    if (out.length >= 20) break;
  }
  return out;
}

function sanitizeSnippets(v: unknown): SoundSnippet[] {
  if (!Array.isArray(v)) return [];
  const triggers = new Set(SNIPPET_TRIGGERS.map((t) => t.id));
  const seen = new Set<string>();
  const out: SoundSnippet[] = [];
  for (const item of v) {
    if (!isRecord(item)) continue;
    const id = str(item["id"], "");
    const dataUrl = str(item["dataUrl"], "");
    if (!id || seen.has(id) || !dataUrl.startsWith("data:audio")) continue;
    if (dataUrl.length > MAX_SNIPPET_BYTES * 1.4) continue;
    seen.add(id);
    const rawTrigger = str(item["trigger"], "throttle");
    out.push({
      id,
      name: str(item["name"], "Snippet").slice(0, 40),
      dataUrl,
      trigger: (triggers.has(rawTrigger as SnippetTrigger)
        ? rawTrigger
        : "throttle") as SnippetTrigger,
      level: num(item["level"], 0.8, 0, 1.5),
      rate: num(item["rate"], 1, 0.5, 2),
      createdAt: num(item["createdAt"], Date.now(), 0, Number.MAX_SAFE_INTEGER),
      everySeconds: num(item["everySeconds"], 25, 5, 300),
    });
    if (out.length >= 12) break;
  }
  return out;
}

function sanitizeCabinEq(v: unknown): CabinEq {
  const r = isRecord(v) ? v : {};
  return {
    low: num(r["low"], 0, -12, 12),
    mid: num(r["mid"], 0, -12, 12),
    high: num(r["high"], 0, -12, 12),
  };
}

function sanitizeDriveMoodByProfile(v: unknown): Record<string, string> {
  if (!isRecord(v)) return {};
  const out: Record<string, string> = {};
  for (const [id, value] of Object.entries(v)) {
    if (typeof value !== "string") continue;
    const mood = value.trim().slice(0, 48);
    if (!mood) continue;
    out[id.slice(0, 64)] = mood;
  }
  return out;
}

function sanitizeShiftFeel(v: unknown): ShiftFeel {
  const r = isRecord(v) ? v : {};
  return {
    shiftMs: num(r["shiftMs"], DEFAULT_SHIFT_FEEL.shiftMs, 40, 400),
    torqueDip: num(r["torqueDip"], DEFAULT_SHIFT_FEEL.torqueDip, 0, 0.6),
    revMatch: num(r["revMatch"], DEFAULT_SHIFT_FEEL.revMatch, 0, 1),
    shiftIntensity: num(r["shiftIntensity"], DEFAULT_SHIFT_FEEL.shiftIntensity, 0, 1),
  };
}

function sanitizePlaylistSegments(
  v: unknown,
  knownIds: Set<string>,
): { profileId: string; minutes: number }[] {
  if (!Array.isArray(v)) return [];
  const out: { profileId: string; minutes: number }[] = [];
  for (const item of v) {
    if (!isRecord(item)) continue;
    const profileId = str(item["profileId"], "");
    if (!profileId || !knownIds.has(profileId)) continue;
    out.push({
      profileId,
      minutes: num(item["minutes"], 15, 1, 240),
    });
    if (out.length >= 24) break;
  }
  return out;
}

function sanitizeProfileRules(v: unknown): ProfileRule[] {
  if (!Array.isArray(v)) return [];
  const layers = new Set<string>(["body", "beds", "accents"]);
  const contexts = new Set(DRIVE_CONTEXTS.map((c) => c.id));
  const out: ProfileRule[] = [];
  for (const item of v) {
    if (!isRecord(item)) continue;
    const id = str(item["id"], "");
    if (!id) continue;
    const metricRaw = str(item["metric"], "speedKmh");
    const metric =
      metricRaw === "throttle" || metricRaw === "regen" || metricRaw === "context"
        ? metricRaw
        : "speedKmh";
    const opRaw = str(item["op"], "gt");
    const op = opRaw === "lt" || opRaw === "eq" ? opRaw : "gt";
    const value: number | DriveContext =
      metric === "speedKmh"
        ? num(item["value"], 110, 0, 300)
        : metric === "context"
          ? contexts.has(String(item["value"]) as DriveContext)
            ? (String(item["value"]) as DriveContext)
            : "city"
          : num(item["value"], 0.6, 0, 1);
    const actionRaw = isRecord(item["action"]) ? item["action"] : {};
    const actionKind = str(actionRaw["kind"], "mixDelta");
    let action: ProfileRule["action"];
    if (actionKind === "playSnippet") {
      action = { kind: "playSnippet", snippetId: str(actionRaw["snippetId"], "") };
      if (!action.snippetId) continue;
    } else if (actionKind === "setEnvironment") {
      action = {
        kind: "setEnvironment",
        environmentId: getEnvironment(
          typeof actionRaw["environmentId"] === "string" ? actionRaw["environmentId"] : null,
        ).id,
      };
    } else {
      const layer = str(actionRaw["layer"], "beds") as LayerKey;
      if (!layers.has(layer)) continue;
      action = {
        kind: "mixDelta",
        layer,
        delta: num(actionRaw["delta"], 0.1, -1, 1),
      };
    }
    out.push({
      id,
      enabled: bool(item["enabled"], true),
      metric,
      op,
      value,
      action,
    });
    if (out.length >= 16) break;
  }
  return out;
}

function sanitizeProfileRulesMap(v: unknown): Record<string, ProfileRule[]> {
  if (!isRecord(v)) return {};
  const out: Record<string, ProfileRule[]> = {};
  for (const [id, rules] of Object.entries(v)) {
    const cleaned = sanitizeProfileRules(rules);
    if (cleaned.length) out[id] = cleaned;
  }
  return out;
}

function sanitizeAutoRules(v: unknown, knownIds: Set<string>): AutoRule[] {
  if (!Array.isArray(v)) return [];
  const contexts = new Set(DRIVE_CONTEXTS.map((c) => c.id));
  const out: AutoRule[] = [];
  for (const item of v) {
    if (!isRecord(item)) continue;
    const id = str(item["id"], "");
    const profileId = str(item["profileId"], "");
    if (!id || !knownIds.has(profileId)) continue;
    const whenRaw = isRecord(item["when"]) ? item["when"] : {};
    const kind = str(whenRaw["kind"], "speedBand");
    let when: AutoRule["when"];
    if (kind === "hour") {
      when = {
        kind: "hour",
        start: num(whenRaw["start"], 0, 0, 23),
        end: num(whenRaw["end"], 8, 0, 24),
      };
    } else if (kind === "driveMinutes") {
      when = { kind: "driveMinutes", min: num(whenRaw["min"], 20, 1, 600) };
    } else if (kind === "context") {
      const context = str(whenRaw["context"], "city") as DriveContext;
      when = {
        kind: "context",
        context: contexts.has(context) ? context : "city",
      };
    } else {
      when = {
        kind: "speedBand",
        minKmh: num(whenRaw["minKmh"], 0, 0, 300),
        maxKmh: num(whenRaw["maxKmh"], 50, 1, 400),
      };
    }
    out.push({ id, enabled: bool(item["enabled"], true), profileId, when });
    if (out.length >= 12) break;
  }
  return out;
}

function sanitizeAutoRulesMode(v: unknown, legacyEnabled: boolean): AutoRulesMode {
  if (v === "off" || v === "suggest" || v === "auto") return v;
  return legacyEnabled ? "auto" : "off";
}

function sanitizeStudioPresets(v: unknown): StudioPreset[] {
  if (!Array.isArray(v)) return [];
  const out: StudioPreset[] = [];
  for (const item of v) {
    if (!isRecord(item)) continue;
    const id = str(item["id"], "");
    if (!id) continue;
    out.push({
      id,
      name: str(item["name"], "Preset").slice(0, 40),
      createdAt: num(item["createdAt"], Date.now(), 0, Number.MAX_SAFE_INTEGER),
      tweaks: sanitizeTweaks(item["tweaks"]),
      mix: normalizeMix(item["mix"]),
      environmentId: getEnvironment(
        typeof item["environmentId"] === "string" ? item["environmentId"] : null,
      ).id,
    });
    if (out.length >= 50) break;
  }
  return out;
}

function sanitizeSavedFusionPresets(v: unknown): SavedFusionPreset[] {
  if (!Array.isArray(v)) return [];
  const out: SavedFusionPreset[] = [];
  for (const item of v) {
    if (!isRecord(item)) continue;
    const id = str(item["id"], "");
    const machineProfileId = str(item["machineProfileId"], "");
    const symphonyProfileId = str(item["symphonyProfileId"], "");
    if (!id || !machineProfileId || !symphonyProfileId) continue;
    out.push({
      id,
      name: str(item["name"], "Fusion").slice(0, 48),
      machineProfileId,
      symphonyProfileId,
      mix: num(item["mix"], 0.6, 0, 1),
      harmonicResonance: num(item["harmonicResonance"], 0.25, 0, 1),
      createdAt: num(item["createdAt"], Date.now(), 0, Number.MAX_SAFE_INTEGER),
    });
    if (out.length >= 40) break;
  }
  return out;
}

function sanitizeSymphonyParams(v: unknown): SymphonyStudioParams {
  if (!isRecord(v)) return { ...DEFAULT_SYMPHONY_PARAMS };
  const instruments = isRecord(v["instruments"])
    ? {
        atmosphere: bool(v["instruments"]["atmosphere"], true),
        drums: bool(v["instruments"]["drums"], true),
        bass: bool(v["instruments"]["bass"], true),
        guitar: bool(v["instruments"]["guitar"], true),
        strings: bool(v["instruments"]["strings"], true),
        lead: bool(v["instruments"]["lead"], true),
      }
    : DEFAULT_SYMPHONY_PARAMS.instruments;
  return {
    energy: num(v["energy"], DEFAULT_SYMPHONY_PARAMS.energy, 0, 1),
    build: num(v["build"], DEFAULT_SYMPHONY_PARAMS.build, 0, 1),
    rhythm: num(v["rhythm"], DEFAULT_SYMPHONY_PARAMS.rhythm, 0, 1),
    melody: num(v["melody"], DEFAULT_SYMPHONY_PARAMS.melody, 0, 1),
    drama: num(v["drama"], DEFAULT_SYMPHONY_PARAMS.drama, 0, 1),
    variation: num(v["variation"], DEFAULT_SYMPHONY_PARAMS.variation, 0, 1),
    instruments,
    transitionFrequency: num(v["transitionFrequency"], 0.5, 0, 1),
    fillFrequency: num(v["fillFrequency"], 0.45, 0, 1),
    climaxSensitivity: num(v["climaxSensitivity"], 0.5, 0, 1),
    minSectionDuration: num(v["minSectionDuration"], 2, 0.5, 12),
    stemMix: isRecord(v["stemMix"])
      ? (Object.fromEntries(
          Object.entries(v["stemMix"]).filter(([, g]) => typeof g === "number"),
        ) as SymphonyStudioParams["stemMix"])
      : {},
  };
}

function sanitizeFusionStudioParams(v: unknown): FusionStudioParams {
  if (!isRecord(v)) return { ...DEFAULT_FUSION_PARAMS };
  return {
    machineProfileId: str(v["machineProfileId"], DEFAULT_FUSION_PARAMS.machineProfileId),
    symphonyProfileId: str(v["symphonyProfileId"], DEFAULT_FUSION_PARAMS.symphonyProfileId),
    mix: num(v["mix"], 0.6, 0, 1),
    machinePresence: num(v["machinePresence"], 0.55, 0, 1),
    musicEnergy: num(v["musicEnergy"], 0.6, 0, 1),
    shiftEmphasis: num(v["shiftEmphasis"], 0.4, 0, 1),
    harmonicResonance: num(v["harmonicResonance"], 0.25, 0, 1),
  };
}

function sanitizeExperiencePresets(v: unknown): ExperiencePreset[] {
  if (!Array.isArray(v)) return [];
  const out: ExperiencePreset[] = [];
  for (const item of v) {
    if (!isRecord(item)) continue;
    const id = str(item["id"], "");
    const kind = item["kind"];
    if (!id || (kind !== "sound" && kind !== "symphony" && kind !== "fusion")) continue;
    const preset: ExperiencePreset = {
      id,
      kind,
      name: str(item["name"], "Preset").slice(0, 48),
      createdAt: num(item["createdAt"], Date.now(), 0, Number.MAX_SAFE_INTEGER),
    };
    if (typeof item["note"] === "string") preset.note = item["note"].slice(0, 160);
    if (typeof item["soundId"] === "string") preset.soundId = item["soundId"];
    if (typeof item["baseProfileId"] === "string") preset.baseProfileId = item["baseProfileId"];
    if (typeof item["symphonyPackId"] === "string") preset.symphonyPackId = item["symphonyPackId"];
    if (item["symphonyParams"] !== undefined)
      preset.symphonyParams = sanitizeSymphonyParams(item["symphonyParams"]);
    if (item["fusionParams"] !== undefined)
      preset.fusionParams = sanitizeFusionStudioParams(item["fusionParams"]);
    out.push(preset);
    if (out.length >= 60) break;
  }
  return out;
}

export interface SettingsIssue {
  field: string;
  detail: string;
}

/**
 * Normalises any stored value into a complete, in-range settings object and
 * reports what had to be repaired, so a partial or corrupted entry can never
 * trap the app in an inconsistent state.
 */
export function sanitizeSettings(input: unknown): {
  settings: ElcamosoSettings;
  issues: SettingsIssue[];
} {
  const issues: SettingsIssue[] = [];
  if (!isRecord(input)) {
    if (input !== undefined && input !== null) {
      issues.push({ field: "root", detail: "Stored value was not an object; defaults used." });
    }
    return { settings: { ...DEFAULT_SETTINGS }, issues };
  }
  const p = input;

  const check = <T>(field: string, value: T, fallback: T, ok: boolean) => {
    if (!ok) issues.push({ field, detail: `Invalid value repaired to ${String(fallback)}.` });
    return ok ? value : fallback;
  };

  const tuning: Record<string, ProfileTuning> = {};
  if (isRecord(p["tuning"])) {
    for (const [id, value] of Object.entries(p["tuning"])) {
      if (!isRecord(value)) {
        issues.push({ field: `tuning.${id}`, detail: "Dropped: not an object." });
        continue;
      }
      tuning[id] = {
        throttle: num(value["throttle"], 1, 0.2, 2),
        response: num(value["response"], 1, 0.2, 2),
        regen: num(value["regen"], 1, 0, 2),
      };
    }
  } else if (p["tuning"] !== undefined) {
    issues.push({ field: "tuning", detail: "Dropped: not an object." });
  }

  const profileGain: Record<string, number> = {};
  if (isRecord(p["profileGain"])) {
    for (const [id, value] of Object.entries(p["profileGain"])) {
      profileGain[id] = num(value, 1, 0.4, 1.6);
    }
  } else if (p["profileGain"] !== undefined) {
    issues.push({ field: "profileGain", detail: "Dropped: not an object." });
  }

  const customSounds = sanitizeCustomSounds(p["customSounds"]);
  if (p["customSounds"] !== undefined && !Array.isArray(p["customSounds"])) {
    issues.push({ field: "customSounds", detail: "Dropped: not a list." });
  }

  const favourites = Array.isArray(p["favourites"])
    ? p["favourites"].filter((f): f is string => typeof f === "string").slice(0, 60)
    : [];

  const knownIds = new Set([
    ...SOUND_PROFILES.map((s) => s.id),
    ...customSounds.map((s) => s.id),
    ...sanitizeSavedFusionPresets(p["savedFusionPresets"]).map((s) => s.id),
  ]);
  const rawProfileId = p["profileId"];
  const profileId = check(
    "profileId",
    typeof rawProfileId === "string" ? rawProfileId : DEFAULT_PROFILE_ID,
    DEFAULT_PROFILE_ID,
    typeof rawProfileId === "string" && knownIds.has(rawProfileId),
  );

  const playlists = sanitizePlaylists(p["playlists"], knownIds);
  const snippets = sanitizeSnippets(p["snippets"]);
  const rawEnvironment = typeof p["environmentId"] === "string" ? p["environmentId"] : null;
  if (rawEnvironment && !ENVIRONMENTS.some((e) => e.id === rawEnvironment)) {
    issues.push({ field: "environmentId", detail: "Unknown environment; open road used." });
  }

  const onboarded = bool(p["onboarded"], false);
  const safetyAcknowledged = bool(p["safetyAcknowledged"], false);

  const settings: ElcamosoSettings = {
    profileId,
    volume: num(p["volume"], DEFAULT_SETTINGS.volume, 0, 1),
    outputBoostDb: num(p["outputBoostDb"], DEFAULT_SETTINGS.outputBoostDb, 0, 6),
    noiseMasking: bool(p["noiseMasking"], DEFAULT_SETTINGS.noiseMasking),
    matchVolumeToSpeed: bool(p["matchVolumeToSpeed"], DEFAULT_SETTINGS.matchVolumeToSpeed),
    matchVolumeToSpeedIntensity: sanitizeRoadLoudnessIntensity(p["matchVolumeToSpeedIntensity"]),
    calmCabin: bool(p["calmCabin"], DEFAULT_SETTINGS.calmCabin),
    bodyCharacter: num(p["bodyCharacter"], DEFAULT_SETTINGS.bodyCharacter, 0, 1),
    mechanicalCharacter: num(p["mechanicalCharacter"], DEFAULT_SETTINGS.mechanicalCharacter, 0, 1),
    demoMotion: bool(p["demoMotion"], false),
    // Every visit starts in Live sound. Silent capture must be picked on purpose each time,
    // so a saved capture mode (or the retired live-and-capture mode) never records a normal drive.
    driveOutputMode: "live",
    captureQuality: p["captureQuality"] === "high-detail" ? "high-detail" : "balanced",
    safetyAcknowledged,
    onboarded,
    onboardingStep: num(p["onboardingStep"], 0, 0, 2),
    lastDriveAt: typeof p["lastDriveAt"] === "number" ? p["lastDriveAt"] : null,
    driveCount: num(p["driveCount"], 0, 0, 1e9),
    reducedMotion: bool(p["reducedMotion"], false),
    haptics: bool(p["haptics"], false),
    motionSensitivity: num(p["motionSensitivity"], 1, 0.4, 2),
    motionNoiseFloor: num(p["motionNoiseFloor"], 0, 0, 10),
    calibratedAt: typeof p["calibratedAt"] === "number" ? p["calibratedAt"] : null,
    tuning,
    profileGain,
    customSounds,
    favourites,
    playlists,
    snippets,
    environmentId: getEnvironment(rawEnvironment).id,
    layerMix: normalizeMix(p["layerMix"]),
    cabinEq: sanitizeCabinEq(p["cabinEq"]),
    shiftFeel: sanitizeShiftFeel(p["shiftFeel"]),
    shiftMapPreset: isShiftMapPresetId(p["shiftMapPreset"])
      ? p["shiftMapPreset"]
      : defaultShiftMapPreset(),
    driveMoodByProfile: sanitizeDriveMoodByProfile(p["driveMoodByProfile"]),
    autoRules: sanitizeAutoRules(p["autoRules"], knownIds),
    autoRulesEnabled: bool(p["autoRulesEnabled"], false),
    autoRulesMode: sanitizeAutoRulesMode(p["autoRulesMode"], bool(p["autoRulesEnabled"], false)),
    latencyCompMs: num(p["latencyCompMs"], 0, 0, 250),
    profileRules: sanitizeProfileRulesMap(p["profileRules"]),
    studioPresets: sanitizeStudioPresets(p["studioPresets"]),
    language: (["en", "de", "ro"].includes(String(p["language"])) ? p["language"] : "en") as Locale,
    units:
      p["units"] === "imperial" || p["units"] === "metric" ? p["units"] : browserDefaultUnits(),
    knotsForNautical: bool(p["knotsForNautical"], true),
    updatedAt: num(p["updatedAt"], Date.now(), 0, Number.MAX_SAFE_INTEGER),
    cloudEnabled: bool(p["cloudEnabled"], false),
    cloudAccountId: typeof p["cloudAccountId"] === "string" ? p["cloudAccountId"] : null,
    accountUserId: typeof p["accountUserId"] === "string" ? p["accountUserId"] : null,
    accountSessionToken:
      typeof p["accountSessionToken"] === "string" ? p["accountSessionToken"] : null,
    accountEmail: typeof p["accountEmail"] === "string" ? p["accountEmail"] : null,
    dynamicDriveTrialActivated: p["dynamicDriveTrialActivated"] === true,
    dynamicDriveTrialConverted: p["dynamicDriveTrialConverted"] === true,
    includeDriveHistory: bool(p["includeDriveHistory"], false),
    analyticsEnabled: bool(p["analyticsEnabled"], false),
    devPanel: bool(p["devPanel"], false),
    debugDriveDiagnostics: bool(p["debugDriveDiagnostics"], false),
    dynamicDrive: bool(p["dynamicDrive"], true),
    teslaFleetTelemetry: bool(p["teslaFleetTelemetry"], false),
    teslaLinkId:
      typeof p["teslaLinkId"] === "string" && p["teslaLinkId"].trim()
        ? p["teslaLinkId"].trim().slice(0, 64)
        : null,
    teslaVehicleVin:
      typeof p["teslaVehicleVin"] === "string" && p["teslaVehicleVin"].trim()
        ? p["teslaVehicleVin"].trim().slice(0, 32)
        : null,
    teslaLinkedAt: typeof p["teslaLinkedAt"] === "number" ? p["teslaLinkedAt"] : null,
    experienceFavourites: Array.isArray(p["experienceFavourites"])
      ? p["experienceFavourites"].filter((f): f is string => typeof f === "string").slice(0, 80)
      : [],
    savedFusionPresets: sanitizeSavedFusionPresets(p["savedFusionPresets"]),
    experiencePresets: sanitizeExperiencePresets(p["experiencePresets"]),
  };

  // Keep the legacy boolean in sync for older UI / exports.
  settings.autoRulesEnabled = settings.autoRulesMode !== "off";

  // A drive that was already acknowledged implies setup is finished. Repairing
  // this here is what keeps inconsistent flags from bouncing you to onboarding.
  if (!settings.onboarded && (settings.safetyAcknowledged || settings.driveCount > 0)) {
    settings.onboarded = true;
    issues.push({
      field: "onboarded",
      detail: "Set to true: this device has already acknowledged safety or driven.",
    });
  }

  return { settings, issues };
}

/* ------------------------------------------------------------ load report */

export type LoadOutcome = "empty" | "ok" | "repaired" | "corrupt" | "unavailable" | "server";

export interface LoadReport {
  outcome: LoadOutcome;
  at: number;
  /** bytes of the stored entry */
  size: number;
  issues: SettingsIssue[];
  message: string;
}

let lastLoad: LoadReport = {
  outcome: "server",
  at: 0,
  size: 0,
  issues: [],
  message: "Not loaded yet.",
};

export function getLastLoadReport(): LoadReport {
  return lastLoad;
}

export function readSettings(): ElcamosoSettings {
  if (typeof window === "undefined") {
    lastLoad = {
      outcome: "server",
      at: Date.now(),
      size: 0,
      issues: [],
      message: "Rendered on the server: defaults used.",
    };
    return DEFAULT_SETTINGS;
  }
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    lastLoad = {
      outcome: "unavailable",
      at: Date.now(),
      size: 0,
      issues: [],
      message: "Storage is blocked on this device: settings stay in memory only.",
    };
    return DEFAULT_SETTINGS;
  }

  if (!raw) {
    lastLoad = {
      outcome: "empty",
      at: Date.now(),
      size: 0,
      issues: [],
      message: "No saved settings yet: defaults used.",
    };
    return { ...DEFAULT_SETTINGS, units: browserDefaultUnits() };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    lastLoad = {
      outcome: "corrupt",
      at: Date.now(),
      size: raw.length,
      issues: [{ field: "root", detail: "Stored JSON could not be parsed." }],
      message: "Saved settings were unreadable and have been reset to defaults.",
    };
    try {
      window.localStorage.removeItem(KEY);
    } catch {
      /* nothing else to do */
    }
    return DEFAULT_SETTINGS;
  }

  const { settings, issues } = sanitizeSettings(parsed);
  lastLoad = {
    outcome: issues.length ? "repaired" : "ok",
    at: Date.now(),
    size: raw.length,
    issues,
    message: issues.length
      ? `Loaded with ${issues.length} repaired value${issues.length === 1 ? "" : "s"}.`
      : "Loaded successfully.",
  };
  if (issues.length) {
    // persist the repair so the same problem is not re-read next time
    try {
      window.localStorage.setItem(KEY, JSON.stringify(settings));
    } catch {
      /* keep the repaired copy in memory */
    }
  }
  return settings;
}

export function writeSettings(next: Partial<ElcamosoSettings>) {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  const merged = sanitizeSettings({
    ...readSettings(),
    ...next,
    updatedAt: Date.now(),
  }).settings;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(merged));
  } catch {
    /* storage unavailable, keep the session in memory only */
  }
  window.dispatchEvent(new CustomEvent("elcamoso:settings"));
  return merged;
}

/** Clears the onboarding flags so the guided setup can be run again. */
export function resetOnboarding() {
  return writeSettings({
    onboarded: false,
    safetyAcknowledged: false,
    onboardingStep: 0,
    driveCount: 0,
  });
}

/** Wipes every stored value: the last-resort recovery. */
export function clearStoredSettings() {
  clearRecentSounds();
  clearCabinSetups();
  clearMemoryLabels();
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* nothing else to do */
  }
  window.dispatchEvent(new CustomEvent("elcamoso:settings"));
  return DEFAULT_SETTINGS;
}

export function readRawStored(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/* ---------------------------------------------------------------- transfer */

const BACKUP_KIND = "elcamoso.settings.backup";
const BACKUP_VERSION = 10;

// Explicit portable-field allowlist: never serialize the whole live settings object.
// A new account, consent, safety, vehicle or device field is private by default.
const PORTABLE_KEYS = [
  "profileId",
  "bodyCharacter",
  "mechanicalCharacter",
  "reducedMotion",
  "haptics",
  "tuning",
  "customSounds",
  "favourites",
  "playlists",
  "snippets",
  "environmentId",
  "layerMix",
  "shiftFeel",
  "shiftMapPreset",
  "driveMoodByProfile",
  "autoRules",
  "autoRulesEnabled",
  "autoRulesMode",
  "profileRules",
  "studioPresets",
  "language",
  "units",
  "knotsForNautical",
  "experienceFavourites",
  "savedFusionPresets",
  "experiencePresets",
] as const satisfies readonly (keyof ElcamosoSettings)[];

export function portableSettings(settings: ElcamosoSettings): Partial<ElcamosoSettings> {
  return Object.fromEntries(PORTABLE_KEYS.map((key) => [key, settings[key]]));
}

/** Replace just portable values, leaving the current account and device intact. */
export function replacePortableSettings(
  current: ElcamosoSettings,
  incoming: ElcamosoSettings,
): ElcamosoSettings {
  return { ...current, ...portableSettings(incoming) };
}

export interface SettingsBackup {
  kind: typeof BACKUP_KIND;
  version: number;
  exportedAt: string;
  /** app fields the importer can report on, even across versions */
  app: { name: "ELCAMOSO" };
  settings: Partial<ElcamosoSettings>;
}

export function buildBackup(): SettingsBackup {
  return {
    kind: BACKUP_KIND,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    app: { name: "ELCAMOSO" },
    settings: portableSettings(readSettings()),
  };
}

/** Downloads the saved profiles and drive settings as a JSON file. */
export function exportSettingsFile() {
  if (typeof window === "undefined") return;
  const blob = new Blob([JSON.stringify(buildBackup(), null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `elcamoso-settings-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/* ------------------------------------------------------ version migration */

/**
 * Older exports used different field names and had no Studio sounds. Each step
 * lifts a payload one version forward, so any earlier backup arrives in the
 * current shape instead of being rejected.
 */
function migratePayload(payload: Record<string, unknown>, version: number) {
  const notes: string[] = [];
  const p: Record<string, unknown> = { ...payload };

  if (version < 2) {
    // v1: single "profile"/"sensitivity" fields, one shared gain, no Garage.
    if (p["profile"] !== undefined && p["profileId"] === undefined) {
      p["profileId"] = p["profile"];
      notes.push("Renamed the saved sound to the current field.");
    }
    if (p["sensitivity"] !== undefined && p["motionSensitivity"] === undefined) {
      p["motionSensitivity"] = p["sensitivity"];
      notes.push("Carried motion sensitivity over from the older format.");
    }
    if (typeof p["gain"] === "number" && !isRecord(p["profileGain"])) {
      const id = typeof p["profileId"] === "string" ? p["profileId"] : DEFAULT_PROFILE_ID;
      p["profileGain"] = { [id]: p["gain"] };
      notes.push("Turned the old single gain into a per-sound balance.");
    }
    if (p["acknowledged"] !== undefined && p["safetyAcknowledged"] === undefined) {
      p["safetyAcknowledged"] = p["acknowledged"];
    }
    if (!Array.isArray(p["customSounds"])) p["customSounds"] = [];
    if (!Array.isArray(p["favourites"])) p["favourites"] = [];
  }

  if (version < 3) {
    // v2: no onboarding step and no drive counter.
    if (p["onboardingStep"] === undefined) {
      p["onboardingStep"] = p["onboarded"] === true ? 2 : 0;
      notes.push("Rebuilt the setup progress from the saved setup state.");
    }
    if (p["driveCount"] === undefined) p["driveCount"] = 0;
    if (p["devPanel"] === undefined) p["devPanel"] = false;
    // dynamicDrive default is applied in v8 (true for unset). Do not force false here.
    if (p["teslaFleetTelemetry"] === undefined) p["teslaFleetTelemetry"] = false;
    if (p["teslaLinkId"] === undefined) p["teslaLinkId"] = null;
    if (p["teslaVehicleVin"] === undefined) p["teslaVehicleVin"] = null;
    if (p["teslaLinkedAt"] === undefined) p["teslaLinkedAt"] = null;
  }

  if (version < 4) {
    // v3: no environments, layer mixer, playlists or snippets.
    if (p["environmentId"] === undefined) {
      p["environmentId"] = DEFAULT_ENVIRONMENT_ID;
      notes.push("Placed older sounds on the open road environment.");
    }
    if (p["layerMix"] === undefined) p["layerMix"] = normalizeMix(undefined);
    if (!Array.isArray(p["playlists"])) p["playlists"] = [];
    if (!Array.isArray(p["snippets"])) p["snippets"] = [];
  }

  if (version < 5) {
    if (p["cabinEq"] === undefined) p["cabinEq"] = DEFAULT_CABIN_EQ;
    if (p["shiftFeel"] === undefined) p["shiftFeel"] = DEFAULT_SHIFT_FEEL;
    if (!Array.isArray(p["autoRules"])) p["autoRules"] = [];
    if (p["autoRulesEnabled"] === undefined) p["autoRulesEnabled"] = false;
    if (!Array.isArray(p["studioPresets"])) p["studioPresets"] = [];
    if (p["language"] === undefined) p["language"] = "en";
    if (p["units"] === undefined) p["units"] = "metric";
    notes.push("Added cabin EQ, shift feel, auto rules and language defaults.");
  }

  if (version < 6) {
    if (p["autoRulesMode"] === undefined) {
      p["autoRulesMode"] = p["autoRulesEnabled"] === true ? "auto" : "off";
    }
    if (p["latencyCompMs"] === undefined) p["latencyCompMs"] = 0;
    if (p["profileRules"] === undefined) p["profileRules"] = {};
    notes.push("Added Motion context rules, Suggest mode and latency match.");
  }

  if (version < 7) {
    if (p["debugDriveDiagnostics"] === undefined) p["debugDriveDiagnostics"] = false;
  }

  if (version < 8) {
    // New default is on, but never overwrite an explicit prior choice of false/true.
    if (p["dynamicDrive"] === undefined) {
      p["dynamicDrive"] = true;
      notes.push(
        "Defaulted Motion-matched gears on for new / unset settings (entitlement still gates).",
      );
    }
  }

  if (version < 9) {
    // Prompt 08 gain staging — do not rewrite an existing saved volume.
    if (p["outputBoostDb"] === undefined) p["outputBoostDb"] = 0;
    if (p["bodyCharacter"] === undefined) p["bodyCharacter"] = 0.5;
    if (p["mechanicalCharacter"] === undefined) p["mechanicalCharacter"] = 0.5;
    notes.push("Added output boost and advanced Body / Mechanical character controls.");
  }

  if (version < 10) {
    if (p["noiseMasking"] === undefined) p["noiseMasking"] = DEFAULT_NOISE_MASKING;
    if (p["matchVolumeToSpeed"] === undefined)
      p["matchVolumeToSpeed"] = DEFAULT_MATCH_VOLUME_TO_SPEED;
    if (p["matchVolumeToSpeedIntensity"] === undefined) {
      p["matchVolumeToSpeedIntensity"] = DEFAULT_MATCH_VOLUME_TO_SPEED_INTENSITY;
    }
    if (p["calmCabin"] === undefined) p["calmCabin"] = DEFAULT_CALM_CABIN;
    notes.push(
      "Added Road Noise Masking (on for signed-in users), Match volume to speed and Calm cabin.",
    );
  }

  return { payload: p, notes };
}

export type ImportMode = "merge" | "replace";

export interface ImportReport {
  version: number;
  mode: ImportMode;
  /** custom sounds that arrived and were kept */
  soundsAdded: number;
  /** custom sounds already present under the same id */
  soundsSkipped: number;
  favouritesAdded: number;
  tuningsMerged: number;
  playlistsAdded: number;
  snippetsAdded: number;
  /** compatibility steps applied to an older file */
  migrations: string[];
  /** values that had to be repaired to fit the current app */
  repairs: SettingsIssue[];
}

interface ParsedBackup {
  settings: ElcamosoSettings;
  report: Pick<ImportReport, "version" | "migrations" | "repairs">;
}

/** Validates, migrates and normalises a backup file into usable settings. */
export function parseBackup(raw: string): ParsedBackup {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error("This file is not valid JSON.");
  }
  if (!isRecord(data)) throw new Error("This file is not an ELCAMOSO backup.");

  const kind = typeof data["kind"] === "string" ? data["kind"] : "";
  if (kind && kind !== BACKUP_KIND) {
    throw new Error("This backup was made by a different app.");
  }

  const version = num(data["version"], 1, 1, 99);
  const body = isRecord(data["settings"]) ? data["settings"] : data;
  if (!isRecord(body)) throw new Error("This backup has no settings in it.");
  if (version > BACKUP_VERSION) {
    // A newer file is still readable: unknown fields are simply dropped.
    const { settings, issues } = sanitizeSettings(body);
    return {
      settings,
      report: {
        version,
        migrations: ["This backup came from a newer version; unknown values were skipped."],
        repairs: issues,
      },
    };
  }

  const { payload, notes } = migratePayload(body, version);
  const { settings, issues } = sanitizeSettings(payload);
  return { settings, report: { version, migrations: notes, repairs: issues } };
}

/**
 * Merges an imported backup into the current setup: Studio sounds, favourites,
 * tuning and balances are added alongside what is already here, and existing
 * ids are never overwritten.
 */
export function mergeBackup(
  current: ElcamosoSettings,
  incoming: ElcamosoSettings,
): {
  settings: ElcamosoSettings;
  soundsAdded: number;
  soundsSkipped: number;
  favouritesAdded: number;
  tuningsMerged: number;
  playlistsAdded: number;
  snippetsAdded: number;
} {
  const existingIds = new Set(current.customSounds.map((s) => s.id));
  const added: CustomSound[] = [];
  let soundsSkipped = 0;
  for (const sound of incoming.customSounds) {
    if (existingIds.has(sound.id)) {
      soundsSkipped += 1;
      continue;
    }
    existingIds.add(sound.id);
    added.push(sound);
  }

  const favourites = Array.from(new Set([...current.favourites, ...incoming.favourites]));
  const favouritesAdded = favourites.length - current.favourites.length;

  const tuning = { ...current.tuning };
  let tuningsMerged = 0;
  for (const [id, value] of Object.entries(incoming.tuning)) {
    if (!tuning[id]) {
      tuning[id] = value;
      tuningsMerged += 1;
    }
  }

  const playlistIds = new Set(current.playlists.map((p) => p.id));
  const playlists = [
    ...current.playlists,
    ...incoming.playlists.filter((p) => !playlistIds.has(p.id)),
  ];
  const snippetIds = new Set(current.snippets.map((s) => s.id));
  const snippets = [
    ...current.snippets,
    ...incoming.snippets.filter((s) => !snippetIds.has(s.id)),
  ].slice(0, 12);

  const settings: ElcamosoSettings = {
    ...current,
    // Prompt 08: keep this device's loudness — do not import another device's volume/boost.
    volume: current.volume,
    outputBoostDb: current.outputBoostDb,
    noiseMasking: current.noiseMasking,
    matchVolumeToSpeed: current.matchVolumeToSpeed,
    matchVolumeToSpeedIntensity: current.matchVolumeToSpeedIntensity,
    calmCabin: current.calmCabin,
    bodyCharacter: incoming.bodyCharacter,
    mechanicalCharacter: incoming.mechanicalCharacter,
    reducedMotion: incoming.reducedMotion,
    haptics: incoming.haptics,
    customSounds: [...current.customSounds, ...added],
    favourites,
    experienceFavourites: Array.from(
      new Set([...current.experienceFavourites, ...incoming.experienceFavourites]),
    ),
    savedFusionPresets: [
      ...current.savedFusionPresets,
      ...incoming.savedFusionPresets.filter(
        (preset) => !current.savedFusionPresets.some((existing) => existing.id === preset.id),
      ),
    ],
    experiencePresets: [
      ...current.experiencePresets,
      ...incoming.experiencePresets.filter(
        (preset) => !current.experiencePresets.some((existing) => existing.id === preset.id),
      ),
    ],
    playlists,
    snippets,
    environmentId: incoming.environmentId,
    layerMix: incoming.layerMix,
    shiftFeel: incoming.shiftFeel,
    shiftMapPreset: incoming.shiftMapPreset,
    driveMoodByProfile: { ...current.driveMoodByProfile, ...incoming.driveMoodByProfile },
    autoRules: incoming.autoRules.length ? incoming.autoRules : current.autoRules,
    autoRulesEnabled: incoming.autoRulesMode !== "off",
    autoRulesMode: incoming.autoRulesMode,
    profileRules: { ...current.profileRules, ...incoming.profileRules },
    studioPresets: incoming.studioPresets.length ? incoming.studioPresets : current.studioPresets,
    language: incoming.language,
    units: incoming.units,
    knotsForNautical: incoming.knotsForNautical,
    tuning,
  };

  // Keep the imported sound selected only if it can actually be resolved here.
  const known = new Set([
    ...SOUND_PROFILES.map((s) => s.id),
    ...settings.customSounds.map((s) => s.id),
  ]);
  if (known.has(incoming.profileId)) settings.profileId = incoming.profileId;

  return {
    settings,
    soundsAdded: added.length,
    soundsSkipped,
    favouritesAdded,
    tuningsMerged,
    playlistsAdded: playlists.length - current.playlists.length,
    snippetsAdded: snippets.length - current.snippets.length,
  };
}

export async function importSettingsFile(
  file: File,
  mode: ImportMode = "merge",
): Promise<ImportReport> {
  const text = await file.text();
  const { settings: incoming, report } = parseBackup(text);

  if (mode === "replace") {
    writeSettings(replacePortableSettings(readSettings(), incoming));
    return {
      ...report,
      mode,
      soundsAdded: incoming.customSounds.length,
      soundsSkipped: 0,
      favouritesAdded: incoming.favourites.length,
      tuningsMerged: Object.keys(incoming.tuning).length,
      playlistsAdded: incoming.playlists.length,
      snippetsAdded: incoming.snippets.length,
    };
  }

  const merged = mergeBackup(readSettings(), incoming);
  writeSettings(merged.settings);
  return {
    ...report,
    mode,
    soundsAdded: merged.soundsAdded,
    soundsSkipped: merged.soundsSkipped,
    favouritesAdded: merged.favouritesAdded,
    tuningsMerged: merged.tuningsMerged,
    playlistsAdded: merged.playlistsAdded,
    snippetsAdded: merged.snippetsAdded,
  };
}

/** Resets volume, tuning, cabin EQ and rules; keeps Garage, snippets, playlists and favourites. */
export function restoreRecommended(): ElcamosoSettings {
  return writeSettings({
    volume: DEFAULT_SETTINGS.volume,
    outputBoostDb: DEFAULT_SETTINGS.outputBoostDb,
    noiseMasking: DEFAULT_SETTINGS.noiseMasking,
    matchVolumeToSpeed: DEFAULT_SETTINGS.matchVolumeToSpeed,
    matchVolumeToSpeedIntensity: DEFAULT_SETTINGS.matchVolumeToSpeedIntensity,
    calmCabin: DEFAULT_SETTINGS.calmCabin,
    bodyCharacter: DEFAULT_SETTINGS.bodyCharacter,
    mechanicalCharacter: DEFAULT_SETTINGS.mechanicalCharacter,
    tuning: {},
    profileGain: {},
    cabinEq: DEFAULT_CABIN_EQ,
    shiftFeel: DEFAULT_SHIFT_FEEL,
    autoRules: [],
    autoRulesEnabled: false,
    autoRulesMode: "off",
    latencyCompMs: 0,
    layerMix: normalizeMix(undefined),
    environmentId: DEFAULT_ENVIRONMENT_ID,
    motionSensitivity: 1,
    motionNoiseFloor: 0,
    reducedMotion: false,
    haptics: false,
    demoMotion: false,
    driveOutputMode: "live",
    captureQuality: "balanced",
  });
}

/** A sound pack is the same backup family, scoped to the active sound and mix. */
export function exportSoundPack() {
  if (typeof window === "undefined") return;
  const current = readSettings();
  const custom = current.customSounds.filter((s) => s.id === current.profileId);
  const pack: SettingsBackup = {
    kind: BACKUP_KIND,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    app: { name: "ELCAMOSO" },
    settings: portableSettings({
      ...DEFAULT_SETTINGS,
      profileId: current.profileId,
      customSounds: custom,
      environmentId: current.environmentId,
      layerMix: current.layerMix,
      snippets: current.snippets,
    }),
  };
  const blob = new Blob([JSON.stringify(pack, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `elcamoso-pack-${current.profileId}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function importSoundPack(file: File): Promise<ImportReport> {
  return importSettingsFile(file, "merge");
}

export type { CabinEq, ShiftFeel };
