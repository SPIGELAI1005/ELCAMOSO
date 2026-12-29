import type { LayerMix } from "@/lib/sound/environments";
import {
  EXPANSION_PROFILES,
  GE_SQUARED_DRIVETRAIN,
  MUSCLE_BOX,
} from "@/lib/sound/profiles-expansion";
import { SYMPHONY_SOUND_PROFILES } from "@/lib/symphony/symphony-profiles";
import { FUSION_SOUND_PROFILES } from "@/lib/fusion/fusion-profiles";
import { WORLD_SOUND_PROFILES } from "@/lib/worlds/world-profiles";
import { applyResolvedAccessToProfiles, type SoundProfileAccess } from "@/lib/sound/profile-access";

export type { SoundProfileAccess } from "@/lib/sound/profile-access";

export type DrivetrainMode = "virtual-transmission" | "continuous";

/** How the improved synth interprets motion (orthogonal to drivetrainMode). */
export type MotionModel =
  | "virtual-transmission"
  | "continuous"
  | "cadence"
  | "ambient"
  | "event-driven"
  | "physical-machine";

export type SourceMode = "procedural" | "sample" | "hybrid";

export type ProfileCategory =
  | "Classic"
  | "Motorsport"
  | "Future"
  | "Nautical"
  | "Aviation"
  | "Nature"
  | "Festive"
  | "Playful"
  | "Heritage"
  | "Machines"
  | "Musical"
  | "Garage";

export type LfoTarget = "pitch" | "filter" | "amp";

/** Rhythmic events that keep time with your speed. */
export type RhythmKind =
  "clack" | "bell" | "blat" | "chug" | "gallop" | "splash" | "creak" | "laugh" | "rotor" | "putt";

/** Continuous atmospheric beds layered under the main voice. */
export type TextureKind =
  "water" | "wind" | "gravel" | "steam" | "crowd" | "rumble" | "sizzle" | "siren";

/** Occasional signature one-shots that give a profile personality. */
export type SignalKind =
  | "horn"
  | "roar"
  | "laugh"
  | "hohoho"
  | "whistle"
  | "seagull"
  | "whip"
  | "neigh"
  | "beam"
  | "sonar"
  | "cackle"
  | "eerie"
  | "scream"
  | "gust"
  | "howl";

export interface RhythmSpec {
  kind: RhythmKind;
  /** events per second at rest */
  baseRate: number;
  /** additional events per second at full load */
  rateScale: number;
  level: number;
  tone: number;
}

export interface TextureSpec {
  kind: TextureKind;
  /** 0..1 level at full load */
  level: number;
  /** centre frequency of the band */
  tone: number;
  /** how strongly the bed follows speed, 0..1 (0 = always present) */
  speedScale?: number;
  /** slow surge rate in Hz, for swell and wash movement */
  surge?: number;
}

export interface SignalSpec {
  kind: SignalKind;
  /** average seconds between events at rest */
  everySeconds: number;
  /** random +/- variation in seconds */
  jitter?: number;
  level: number;
  tone: number;
  /** true = fires more often the faster you go */
  speedLinked?: boolean;
}

export interface ProfileVoice {
  baseFrequency: number;
  harmonics: number[];
  /** how quickly the mark's waves fill with load */
  waveResponse: number;
  filterBase: number;
  filterRange: number;
  noise: number;
  detune: number;
  wave: OscillatorType;
  /** scales the harmonic core (default 1). Lower for rhythm-led profiles. */
  coreLevel?: number;
  /** optional resonance override for the main voice filter */
  filterQ?: number;
  /** broadband bed under the core; pink suits jets and wind better than white */
  noiseColor?: "white" | "pink";
  lfoRate?: number;
  lfoDepth?: number;
  lfoTarget?: LfoTarget;
  rhythm?: RhythmSpec;
  /** additional rhythmic layer, e.g. wheels under hooves */
  rhythmB?: RhythmSpec;
  textures?: TextureSpec[];
  signals?: SignalSpec[];
}

export interface SoundProfile {
  id: string;
  name: string;
  category: ProfileCategory;
  traits: [string, string, string];
  description: string;
  drivetrainMode: DrivetrainMode;
  /** Improved-synth motion interpretation; defaults from drivetrainMode / family. */
  motionModel?: MotionModel;
  /** procedural | sample | hybrid - all current built-ins are procedural or hybrid. */
  sourceMode?: SourceMode;
  /** timbre parameters consumed by the synthesis layer */
  voice: ProfileVoice;
  /**
   * Built-in drivetrain personality id (see drivetrain-personalities.ts).
   * Drives Dynamic Drive simulation, audio transients, and legacy transmission sync.
   */
  drivetrainPersonalityId?: string;
  transmission?: {
    /** rpm-per-km/h slope per gear (rpm = kmh × slope). */
    gearRatios: number[];
    idleRpm: number;
    redlineRpm: number;
    shiftSmoothing: number;
    /**
     * Optional upshift RPM sampled at demand breakpoints 0, 0.15, 0.35, 0.6, 0.8, 1
     * (same curve as the Dynamic Drive simulator). Falls back to a generic curve when absent.
     */
    upshiftRpmByDemand?: number[];
    /** Optional RPM below which the box drops a gear on coast. */
    downshiftRpm?: number;
  };
  /** true for user-made profiles created in the Studio */
  custom?: boolean;
  /** the built-in profile a custom sound was derived from */
  baseId?: string;
  createdAt?: number;
  /** driving environment the sound was designed in */
  environmentId?: string;
  /** per-layer mixer saved with a Studio sound */
  mix?: LayerMix;
  /** Commercial access tier; resolved from config when omitted on built-ins. */
  access?: SoundProfileAccess;
}

// Fallback legacy boxes for virtual-transmission profiles without a drivetrain personality.
// gearRatios are physical rpm-per-km/h slopes (rpm = kmh × slope), matching
// personalityLegacyTransmission - 1st gear ≈ 100-115 rpm/kmh so shifts land at road speeds.
const GT_BOX = {
  gearRatios: [98, 62, 43, 32, 26, 22],
  idleRpm: 700,
  redlineRpm: 6600,
  shiftSmoothing: 0.16,
};

// Racing V10 (high-rev-v10): Spec §4.5 - 6-speed ASG-type (LFA-class)
// Ratios: 3.231/2.188/1.609/1.233/1.000/0.794, final 4.10, tyre 2.19m
// rpm/kmh: G1=101, G2=68, G3=50, G4=38, G5=31, G6=25
const V10_BOX = {
  gearRatios: [101, 68, 50, 38, 31, 25],
  idleRpm: 1000,
  redlineRpm: 9000,
  shiftSmoothing: 0.08,
};

// Race Car (flat-plane-v8-track): Spec §4.6 - 458-type 7-speed DCT
// Ratios: 3.08/2.18/1.63/1.29/1.03/0.84/0.69, final 5.14, tyre 2.07m
// rpm/kmh: G1=128, G2=90, G3=68, G4=53, G5=43, G6=35, G7=29
const TRACK_V8_BOX = {
  gearRatios: [128, 90, 68, 53, 43, 35, 29],
  idleRpm: 1000,
  redlineRpm: 9000,
  shiftSmoothing: 0.06,
};

// Rally Car (rally-turbo-3): 6-speed GR Yaris per spec §4
// Final drive 3.941 (gears 1-4), 3.350 (gears 5-6), wheel 1.98m
// rpm/kmh = ratio × finalDrive × 1000 / (1.98 × 60)
const RALLY_BOX = {
  gearRatios: [117, 74, 51, 39, 28, 24],
  idleRpm: 950,
  redlineRpm: 6800,
  shiftSmoothing: 0.1,
};

/**
 * The original Private Jet turbofan profile (continuous, no gears). No longer in the
 * catalog by itself: Private Jet Oberpfaffenhofen plays it as the parked wind bed
 * (src/lib/sound/private-jet/airfield.ts) under the Ge-Squared O))) sound.
 */
export const PRIVATE_JET_TURBOFAN_PROFILE: SoundProfile = {
  id: "private-jet",
  name: "Private Jet Oberpfaffenhofen",
  category: "Aviation",
  traits: ["Refined", "Spooling", "Effortless"],
  description:
    "Twin turbofans behind a calm cabin: smooth pink roar, a clean whistle on spool-up, long sigh on lift.",
  drivetrainMode: "continuous",
  voice: {
    baseFrequency: 1100,
    harmonics: [1, 1.005],
    waveResponse: 1.05,
    filterBase: 1100,
    filterRange: 8200,
    noise: 0.35,
    noiseColor: "pink",
    detune: 2,
    wave: "sine",
    coreLevel: 0.18,
    filterQ: 0.65,
    textures: [
      { kind: "wind", level: 0.24, tone: 2600, speedScale: 1, surge: 0.15 },
      { kind: "sizzle", level: 0.09, tone: 7800, speedScale: 0.95 },
      { kind: "rumble", level: 0.2, tone: 58, speedScale: 0.65 },
    ],
  },
};

/**
 * Private Jet Oberpfaffenhofen (id kept as "private-jet" so links, favourites and saved
 * data keep working). Drives with Ge-Squared's gears and sound; the turbofan voice stays
 * as the profile voice for the parked bed and the switch-loudness estimate.
 */
export const PRIVATE_JET_OBERPFAFFENHOFEN: SoundProfile = {
  ...PRIVATE_JET_TURBOFAN_PROFILE,
  traits: ["Thumping Pull", "Take-off Whistle", "Wing Check"],
  description:
    "Parked on the Oberpfaffenhofen apron: a slow turbofan wind and the wing flaps being checked before departure. Roll out and a deep, thumping pull carries you through acceleration and cruise, with a turbo whistle on every take-off and a crackle when you lift.",
  ...GE_SQUARED_DRIVETRAIN,
};

const BUILT_IN_SOUND_PROFILES: SoundProfile[] = [
  {
    id: "gt-v8",
    name: "GT V8",
    category: "Classic",
    traits: ["Deep", "Mechanical", "Powerful"],
    description: "A wide, low-slung character with weight behind every movement.",
    drivetrainMode: "virtual-transmission",
    drivetrainPersonalityId: "gt-v8",
    voice: {
      baseFrequency: 26,
      harmonics: [1, 2, 3, 4.02, 6],
      waveResponse: 0.8,
      filterBase: 220,
      filterRange: 2400,
      noise: 0.12,
      detune: 7,
      wave: "sawtooth",
      textures: [
        { kind: "rumble", level: 0.3, tone: 90, speedScale: 0.7, surge: 0.5 },
        { kind: "wind", level: 0.16, tone: 1400, speedScale: 1 },
      ],
    },
    transmission: GT_BOX,
  },
  {
    id: "racing-v10",
    name: "Racing V10",
    category: "Motorsport",
    traits: ["Sharp", "High-Rev", "Responsive"],
    description: "Tight, urgent and metallic. Climbs fast and reacts the instant you ask.",
    drivetrainMode: "virtual-transmission",
    drivetrainPersonalityId: "high-rev-v10",
    voice: {
      baseFrequency: 34,
      harmonics: [1, 2, 3.01, 5, 7.03, 9],
      waveResponse: 1.15,
      filterBase: 420,
      filterRange: 4600,
      noise: 0.1,
      detune: 4,
      wave: "sawtooth",
      textures: [
        { kind: "sizzle", level: 0.14, tone: 4200, speedScale: 1 },
        { kind: "wind", level: 0.2, tone: 1800, speedScale: 1 },
      ],
    },
    transmission: V10_BOX,
  },
  {
    id: "cyber-pulse",
    name: "Cyber Pulse",
    category: "Future",
    traits: ["Electric", "Futuristic", "Immersive"],
    description: "One continuous rise. No shifts, only motion, glide and regeneration.",
    drivetrainMode: "continuous",
    voice: {
      baseFrequency: 62,
      harmonics: [1, 1.5, 2, 3.01],
      waveResponse: 1,
      filterBase: 300,
      filterRange: 3600,
      noise: 0.08,
      noiseColor: "pink",
      detune: 11,
      wave: "sawtooth",
      filterQ: 2.2,
      textures: [{ kind: "sizzle", level: 0.12, tone: 5200, speedScale: 1, surge: 0.3 }],
    },
  },
  {
    id: "race-car",
    name: "Race Car",
    category: "Motorsport",
    traits: ["Track", "Aggressive", "Precise"],
    description: "Circuit-bred and edgy, with a hard shift and a bright top end.",
    drivetrainMode: "virtual-transmission",
    drivetrainPersonalityId: "flat-plane-v8-track",
    voice: {
      baseFrequency: 40,
      harmonics: [1, 2, 3, 4, 5.02, 8],
      waveResponse: 1.2,
      filterBase: 500,
      filterRange: 5200,
      noise: 0.12,
      detune: 3,
      wave: "sawtooth",
      textures: [
        { kind: "wind", level: 0.26, tone: 2200, speedScale: 1 },
        { kind: "crowd", level: 0.08, tone: 700, speedScale: 0.3, surge: 0.12 },
      ],
    },
    transmission: TRACK_V8_BOX,
  },
  {
    id: "rally-car",
    name: "Rally Car",
    category: "Motorsport",
    traits: ["Gravel", "Turbo", "Raw"],
    description: "Loose-surface energy: turbo whistle, stone spray and a gritty texture.",
    drivetrainMode: "virtual-transmission",
    drivetrainPersonalityId: "rally-turbo-3",
    voice: {
      baseFrequency: 30,
      harmonics: [1, 2, 3.04, 4.5],
      waveResponse: 1,
      filterBase: 340,
      filterRange: 3800,
      noise: 0.19,
      detune: 12,
      wave: "square",
      lfoRate: 0.8,
      lfoDepth: 900,
      lfoTarget: "filter",
      textures: [
        { kind: "gravel", level: 0.34, tone: 2600, speedScale: 1, surge: 3.2 },
        { kind: "rumble", level: 0.22, tone: 110, speedScale: 0.8 },
      ],
      signals: [
        { kind: "whistle", everySeconds: 9, jitter: 4, level: 0.1, tone: 3200, speedLinked: true },
      ],
    },
    transmission: RALLY_BOX,
  },
  {
    id: "space-ship",
    name: "Space Ship",
    category: "Future",
    traits: ["Vast", "Cinematic", "Weightless"],
    description: "A deep hull drone that swells as you gather momentum.",
    drivetrainMode: "continuous",
    voice: {
      baseFrequency: 44,
      harmonics: [1, 1.51, 2.02, 2.99, 4.5],
      waveResponse: 0.7,
      filterBase: 180,
      filterRange: 2600,
      noise: 0.11,
      detune: 18,
      wave: "triangle",
      lfoRate: 0.14,
      lfoDepth: 700,
      lfoTarget: "filter",
      textures: [
        { kind: "rumble", level: 0.32, tone: 60, speedScale: 0.5, surge: 0.18 },
        { kind: "sizzle", level: 0.08, tone: 6000, speedScale: 0.8, surge: 0.22 },
      ],
      signals: [{ kind: "beam", everySeconds: 14, jitter: 7, level: 0.07, tone: 900 }],
    },
  },
  {
    id: "ufo",
    name: "UFO",
    category: "Future",
    traits: ["Theremin", "Gliding", "Otherworldly"],
    description:
      "A classic saucer theremin: high wavering tone, continuous glides, and that eerie sci-fi moan as you move.",
    drivetrainMode: "continuous",
    voice: {
      baseFrequency: 740,
      harmonics: [1],
      waveResponse: 1.35,
      filterBase: 1200,
      filterRange: 3600,
      noise: 0.02,
      detune: 4,
      wave: "sine",
      coreLevel: 0.7,
      lfoRate: 6,
      lfoDepth: 80,
      lfoTarget: "pitch",
      textures: [],
      signals: [],
    },
  },
  {
    id: "speed-boat",
    name: "Speed Boat",
    category: "Nautical",
    traits: ["Spray", "Planing", "Open Water"],
    description:
      "Outboard bite with water rushing past the hull and spray thrown up as you come on plane.",
    drivetrainMode: "continuous",
    voice: {
      baseFrequency: 55,
      harmonics: [1, 2.02, 3.01],
      waveResponse: 1.05,
      filterBase: 280,
      filterRange: 2800,
      noise: 0.21,
      noiseColor: "pink",
      detune: 11,
      wave: "sawtooth",
      coreLevel: 0.55,
      filterQ: 1.1,
      rhythm: { kind: "splash", baseRate: 1.4, rateScale: 5.5, level: 0.32, tone: 1100 },
      rhythmB: { kind: "chug", baseRate: 8, rateScale: 34, level: 0.14, tone: 160 },
      textures: [
        { kind: "water", level: 0.34, tone: 1600, speedScale: 1, surge: 0.65 },
        { kind: "water", level: 0.2, tone: 280, speedScale: 0.85, surge: 0.35 },
        { kind: "wind", level: 0.14, tone: 2800, speedScale: 1 },
      ],
      signals: [{ kind: "seagull", everySeconds: 17, jitter: 9, level: 0.07, tone: 1700 }],
    },
  },
  {
    id: "cruise-ship",
    name: "Cruise Ship",
    category: "Nautical",
    traits: ["Enormous", "Slow", "Serene"],
    description: "A vast low horn, engine-room hum and the endless wash of water down the hull.",
    drivetrainMode: "continuous",
    voice: {
      baseFrequency: 28,
      harmonics: [1, 1.5, 2],
      waveResponse: 0.5,
      filterBase: 90,
      filterRange: 700,
      noise: 0.12,
      noiseColor: "pink",
      detune: 14,
      wave: "sine",
      coreLevel: 0.7,
      filterQ: 0.9,
      lfoRate: 0.09,
      lfoDepth: 180,
      lfoTarget: "filter",
      textures: [
        { kind: "water", level: 0.38, tone: 650, speedScale: 0.85, surge: 0.14 },
        { kind: "rumble", level: 0.4, tone: 48, speedScale: 0.35, surge: 0.08 },
      ],
      signals: [
        { kind: "horn", everySeconds: 21, jitter: 8, level: 0.18, tone: 78 },
        { kind: "seagull", everySeconds: 26, jitter: 12, level: 0.05, tone: 1500 },
      ],
    },
  },
  {
    id: "santa-sleigh",
    name: "Santa V8 Sleigh",
    category: "Festive",
    traits: ["V8", "Christmas Bells", "Joyful"],
    description:
      "Santa's sleigh with the American Muscle V8 under the hood: the same lumpy idle and thunderous pulls, with sleigh bells that stir as you pull away and sway gently with the drive.",
    drivetrainMode: "virtual-transmission",
    motionModel: "virtual-transmission",
    sourceMode: "procedural",
    // Sound = American Muscle V8 (SOUND_ALIASES in engine.ts) + speed-responsive Christmas bells.
    // Id kept as "santa-sleigh" so saved settings, favourites and the Garage keep working.
    drivetrainPersonalityId: "american-v8",
    voice: {
      baseFrequency: 24,
      harmonics: [1, 2, 2.98, 4],
      waveResponse: 0.75,
      filterBase: 180,
      filterRange: 2200,
      noise: 0.17,
      detune: 14,
      wave: "sawtooth",
      textures: [{ kind: "rumble", level: 0.36, tone: 95, speedScale: 0.6, surge: 0.7 }],
    },
    transmission: MUSCLE_BOX,
  },
  {
    id: "wild-west-carriage",
    name: "Wild West Carriage",
    category: "Heritage",
    traits: ["Hooves", "Wooden", "Dusty"],
    description:
      "Four-beat hooves on hard ground, wooden wheels grinding gravel and the crack of a whip.",
    drivetrainMode: "continuous",
    voice: {
      baseFrequency: 58,
      harmonics: [1, 2.03, 3.1],
      waveResponse: 0.9,
      filterBase: 240,
      filterRange: 1400,
      noise: 0.08,
      detune: 16,
      wave: "triangle",
      rhythm: { kind: "gallop", baseRate: 0.9, rateScale: 2.6, level: 0.3, tone: 380 },
      rhythmB: { kind: "creak", baseRate: 0.5, rateScale: 1.3, level: 0.12, tone: 180 },
      textures: [
        { kind: "gravel", level: 0.3, tone: 2100, speedScale: 1, surge: 2.4 },
        { kind: "wind", level: 0.12, tone: 900, speedScale: 0.6 },
      ],
      signals: [
        { kind: "whip", everySeconds: 13, jitter: 7, level: 0.16, tone: 2600, speedLinked: true },
        { kind: "neigh", everySeconds: 24, jitter: 12, level: 0.12, tone: 420 },
      ],
    },
  },
  {
    id: "dracula-carriage",
    name: "Dracula Carriage",
    category: "Heritage",
    traits: ["Hooves", "Haunted", "Gothic"],
    description:
      "A ghostly coach at midnight: galloping hooves, howling wind, an evil laugh in the dark and a gothic orchestra rising with your speed.",
    drivetrainMode: "continuous",
    voice: {
      baseFrequency: 52,
      harmonics: [1, 2.03, 3.1],
      waveResponse: 0.9,
      filterBase: 220,
      filterRange: 1300,
      noise: 0.08,
      detune: 18,
      wave: "triangle",
      rhythm: { kind: "gallop", baseRate: 0.9, rateScale: 2.6, level: 0.28, tone: 360 },
      rhythmB: { kind: "creak", baseRate: 0.5, rateScale: 1.3, level: 0.13, tone: 160 },
      textures: [
        { kind: "gravel", level: 0.24, tone: 1900, speedScale: 1, surge: 2.2 },
        { kind: "wind", level: 0.24, tone: 700, speedScale: 0.25, surge: 0.6 },
      ],
      signals: [
        { kind: "gust", everySeconds: 11, jitter: 5, level: 0.12, tone: 700, speedLinked: true },
      ],
    },
  },
  {
    id: "romanian-85-carriage",
    name: "Romanian '85 Carriage",
    category: "Heritage",
    traits: ["Cobblestone", "Iron-Rimmed", "Village"],
    description:
      "A single patient horse, iron-rimmed wheels ringing on cobbles and a cart that creaks with every rut.",
    drivetrainMode: "continuous",
    voice: {
      baseFrequency: 46,
      harmonics: [1, 2.02, 2.98],
      waveResponse: 0.7,
      filterBase: 200,
      filterRange: 1100,
      noise: 0.07,
      detune: 13,
      wave: "triangle",
      rhythm: { kind: "clack", baseRate: 1.4, rateScale: 4.2, level: 0.26, tone: 720 },
      rhythmB: { kind: "creak", baseRate: 0.34, rateScale: 1.1, level: 0.16, tone: 150 },
      textures: [
        { kind: "gravel", level: 0.2, tone: 1500, speedScale: 0.9, surge: 1.6 },
        { kind: "rumble", level: 0.14, tone: 95, speedScale: 0.7, surge: 0.7 },
      ],
      signals: [
        { kind: "neigh", everySeconds: 20, jitter: 10, level: 0.13, tone: 380 },
        { kind: "whistle", everySeconds: 30, jitter: 14, level: 0.05, tone: 1900 },
      ],
    },
  },
  {
    id: "laughing-machine",
    name: "Laughing Machine",
    category: "Playful",
    traits: ["Giggling", "Contagious", "Absurd"],
    description:
      "The faster you go, the harder it laughs. Accelerate hard and the whole cabin cracks up.",
    drivetrainMode: "continuous",
    voice: {
      baseFrequency: 88,
      harmonics: [1, 2.01, 3.04],
      waveResponse: 1.35,
      filterBase: 480,
      filterRange: 2800,
      noise: 0.04,
      detune: 9,
      wave: "triangle",
      coreLevel: 0.18,
      rhythm: { kind: "laugh", baseRate: 0.8, rateScale: 3.6, level: 0.55, tone: 210 },
      textures: [{ kind: "crowd", level: 0.1, tone: 900, speedScale: 0.85, surge: 0.55 }],
      signals: [{ kind: "laugh", everySeconds: 4, jitter: 2, level: 0.42, tone: 160 }],
    },
  },
  {
    id: "farting-car",
    name: "Farting Car",
    category: "Playful",
    traits: ["Rude", "Bubbly", "Ridiculous"],
    description: "Exactly what it sounds like. Accelerate at your own social risk.",
    drivetrainMode: "virtual-transmission",
    voice: {
      baseFrequency: 22,
      harmonics: [1, 1.98, 3.4],
      waveResponse: 1,
      filterBase: 140,
      filterRange: 900,
      noise: 0.13,
      detune: 24,
      wave: "square",
      lfoRate: 11,
      lfoDepth: 140,
      lfoTarget: "pitch",
      rhythm: { kind: "blat", baseRate: 1.1, rateScale: 6.5, level: 0.42, tone: 90 },
      coreLevel: 0.22,
    },
    transmission: { ...GT_BOX, redlineRpm: 5200 },
  },
  {
    id: "steam-train",
    name: "Steam Train",
    category: "Heritage",
    traits: ["Chuffing", "Iron", "Nostalgic"],
    description: "Pistons, escaping steam and a far-off whistle as the line opens up ahead.",
    drivetrainMode: "continuous",
    voice: {
      baseFrequency: 36,
      harmonics: [1, 2.02],
      waveResponse: 0.8,
      filterBase: 160,
      filterRange: 1400,
      noise: 0.17,
      noiseColor: "pink",
      detune: 10,
      wave: "triangle",
      coreLevel: 0.45,
      filterQ: 1.0,
      rhythm: { kind: "chug", baseRate: 1.4, rateScale: 8.5, level: 0.38, tone: 200 },
      rhythmB: { kind: "clack", baseRate: 0.9, rateScale: 6, level: 0.12, tone: 1200 },
      textures: [
        { kind: "steam", level: 0.4, tone: 3600, speedScale: 0.85, surge: 1.0 },
        { kind: "rumble", level: 0.26, tone: 70, speedScale: 0.9 },
      ],
      signals: [
        { kind: "whistle", everySeconds: 18, jitter: 9, level: 0.18, tone: 880, speedLinked: true },
      ],
    },
  },
  {
    id: "kazoo-kart",
    name: "Kazoo Kart",
    category: "Playful",
    traits: ["Buzzy", "Silly", "Tiny"],
    description: "A pocket-sized buzz with far more enthusiasm than horsepower.",
    drivetrainMode: "virtual-transmission",
    voice: {
      baseFrequency: 54,
      harmonics: [1, 2.01, 3.02, 4.05],
      waveResponse: 1.25,
      filterBase: 800,
      filterRange: 3200,
      noise: 0.06,
      detune: 20,
      wave: "square",
      lfoRate: 14,
      lfoDepth: 30,
      lfoTarget: "amp",
      coreLevel: 0.55,
      signals: [],
    },
    transmission: { ...V10_BOX, idleRpm: 1400, redlineRpm: 11000, shiftSmoothing: 0.07 },
  },
  {
    id: "turbine-jet",
    name: "Turbine Jet",
    category: "Aviation",
    // Fighter Jet: sound = Rocket Car while moving (SOUND_ALIASES in engine.ts); this
    // turbofan voice stays the parked idle bed (src/lib/sound/private-jet/fighter-jet.ts).
    traits: ["Fighter Jet", "Afterburner", "Brutal"],
    description:
      "A fighter on the line: turbofan idle and snappy control-surface checks while parked, then a brutal rocket-thrust roar with an afterburner light and a screaming turbine whistle on every take-off.",
    drivetrainMode: "continuous",
    voice: {
      baseFrequency: 920,
      harmonics: [1, 1.01],
      waveResponse: 1.15,
      filterBase: 900,
      filterRange: 7800,
      noise: 0.39,
      noiseColor: "pink",
      detune: 3,
      wave: "sine",
      coreLevel: 0.22,
      filterQ: 0.7,
      textures: [
        { kind: "wind", level: 0.28, tone: 2200, speedScale: 1, surge: 0.2 },
        { kind: "sizzle", level: 0.12, tone: 7200, speedScale: 1 },
        { kind: "rumble", level: 0.28, tone: 55, speedScale: 0.75 },
      ],
    },
  },
  {
    id: "helicopter",
    name: "Helicopter",
    category: "Aviation",
    traits: ["Chopping", "Powerful", "Hovering"],
    description:
      "Main-rotor blade slap with a thin turbine whine underneath. The chop quickens as you push harder.",
    drivetrainMode: "continuous",
    voice: {
      baseFrequency: 480,
      harmonics: [1, 2.01],
      waveResponse: 0.9,
      filterBase: 900,
      filterRange: 2800,
      noise: 0.14,
      noiseColor: "pink",
      detune: 4,
      wave: "sine",
      coreLevel: 0.16,
      filterQ: 0.85,
      rhythm: { kind: "rotor", baseRate: 4.2, rateScale: 11, level: 0.62, tone: 42 },
      textures: [
        { kind: "wind", level: 0.22, tone: 1600, speedScale: 0.75, surge: 0.45 },
        { kind: "rumble", level: 0.3, tone: 60, speedScale: 0.55, surge: 0.3 },
      ],
    },
  },
  // Sound = Ge-Squared O))) unchanged (SOUND_ALIASES in engine.ts) with an airfield frame:
  // parked = the old turbofan wind bed + wing checks, take-off = turbo whistle.
  PRIVATE_JET_OBERPFAFFENHOFEN,
  {
    id: "wiesn-tractor",
    name: "Oide Wiesn Tractor",
    category: "Heritage",
    traits: ["Single-Cylinder", "Stubborn", "Bavarian"],
    description:
      "A Lanz-style hot-bulb: one enormous stroke at a time, flywheel inertia and a smoky stack. Peak around 630 RPM, never a diesel car pitched down.",
    drivetrainMode: "virtual-transmission",
    drivetrainPersonalityId: "single-cylinder-ag",
    voice: {
      baseFrequency: 12,
      harmonics: [1, 2.02],
      waveResponse: 0.45,
      filterBase: 120,
      filterRange: 700,
      noise: 0.15,
      noiseColor: "pink",
      detune: 18,
      wave: "square",
      coreLevel: 0.35,
      rhythm: { kind: "putt", baseRate: 1.2, rateScale: 3.5, level: 0.42, tone: 95 },
      rhythmB: { kind: "creak", baseRate: 0.2, rateScale: 0.5, level: 0.08, tone: 130 },
      textures: [
        { kind: "rumble", level: 0.28, tone: 65, speedScale: 0.5, surge: 0.8 },
        { kind: "crowd", level: 0.06, tone: 760, speedScale: 0.2, surge: 0.15 },
      ],
    },
    transmission: {
      gearRatios: [22, 14, 10, 7.5],
      idleRpm: 280,
      redlineRpm: 650,
      shiftSmoothing: 0.55,
    },
  },
  {
    id: "open-wind",
    name: "Open Wind",
    category: "Nature",
    traits: ["Airy", "Calm", "Weightless"],
    description:
      "Only air. A soft rush that opens as you gather speed and settles into a sigh when you lift off.",
    drivetrainMode: "continuous",
    voice: {
      baseFrequency: 40,
      harmonics: [1, 2.5],
      waveResponse: 0.55,
      filterBase: 220,
      filterRange: 1800,
      noise: 0.33,
      noiseColor: "pink",
      detune: 15,
      wave: "sine",
      coreLevel: 0.25,
      filterQ: 0.8,
      lfoRate: 0.12,
      lfoDepth: 200,
      lfoTarget: "filter",
      textures: [
        { kind: "wind", level: 0.32, tone: 1100, speedScale: 1, surge: 0.22 },
        { kind: "wind", level: 0.16, tone: 3000, speedScale: 1, surge: 0.45 },
        { kind: "rumble", level: 0.1, tone: 55, speedScale: 0.45, surge: 0.12 },
      ],
    },
  },
  {
    id: "storm-glider",
    name: "Storm Glider",
    category: "Nature",
    traits: ["Gusting", "Wild", "Cinematic"],
    description:
      "Wind with weather in it: gusts that swell and tear past you, with distant thunder rolling underneath.",
    drivetrainMode: "continuous",
    voice: {
      baseFrequency: 34,
      harmonics: [1, 1.98],
      waveResponse: 0.7,
      filterBase: 160,
      filterRange: 2400,
      noise: 0.3,
      noiseColor: "pink",
      detune: 26,
      wave: "triangle",
      coreLevel: 0.3,
      filterQ: 0.9,
      lfoRate: 0.35,
      lfoDepth: 700,
      lfoTarget: "filter",
      textures: [
        { kind: "wind", level: 0.3, tone: 850, speedScale: 0.9, surge: 0.75 },
        { kind: "wind", level: 0.16, tone: 4000, speedScale: 1, surge: 1.3 },
        { kind: "rumble", level: 0.34, tone: 45, speedScale: 0.35, surge: 0.09 },
      ],
      signals: [{ kind: "beam", everySeconds: 20, jitter: 10, level: 0.07, tone: 260 }],
    },
  },
  ...EXPANSION_PROFILES,
  ...SYMPHONY_SOUND_PROFILES,
  ...WORLD_SOUND_PROFILES,
  ...FUSION_SOUND_PROFILES,
];

export const SOUND_PROFILES: SoundProfile[] =
  applyResolvedAccessToProfiles(BUILT_IN_SOUND_PROFILES);

export const PROFILE_CATEGORIES: ProfileCategory[] = [
  "Classic",
  "Motorsport",
  "Future",
  "Nautical",
  "Aviation",
  "Machines",
  "Nature",
  "Heritage",
  "Musical",
  "Festive",
  "Playful",
  "Garage",
];

/** Default selection — must remain a permanent free Sound Profile id. */
export const DEFAULT_PROFILE_ID = "racing-v10";

/* ------------------------------------------------ custom profile registry */

let CUSTOM_PROFILES: SoundProfile[] = [];

/** Studio-made profiles are registered at runtime so getProfile can resolve them. */
export function registerCustomProfiles(list: SoundProfile[]) {
  CUSTOM_PROFILES = list;
}

export function getCustomProfiles(): SoundProfile[] {
  return CUSTOM_PROFILES;
}

export function allProfiles(): SoundProfile[] {
  return [...SOUND_PROFILES, ...CUSTOM_PROFILES];
}

export function getProfile(id: string | null | undefined): SoundProfile {
  if (id === "time-machine-eras") id = "time-machine"; // compatibility with previous preview links
  return (
    CUSTOM_PROFILES.find((p) => p.id === id) ??
    SOUND_PROFILES.find((p) => p.id === id) ??
    SOUND_PROFILES[0]!
  );
}

/**
 * Rough perceived-intensity estimate for a profile, 0..1. Used to warn before
 * switching into something that will feel much louder than the current sound.
 */
export function estimateIntensity(profile: SoundProfile): number {
  const v = profile.voice;
  const textures = (v.textures ?? []).reduce((sum, t) => sum + t.level, 0);
  const rhythms = (v.rhythm?.level ?? 0) + (v.rhythmB?.level ?? 0);
  const signals = (v.signals ?? []).reduce((sum, s) => sum + s.level, 0);
  const brightness = Math.min(1, v.filterRange / 7000);
  const raw = v.noise * 0.5 + textures * 0.55 + rhythms * 0.7 + signals * 0.4 + brightness * 0.45;
  return Math.max(0, Math.min(1, raw / 1.9));
}

export type IntensityBand = "gentle" | "balanced" | "intense";

export function intensityBand(profile: SoundProfile): IntensityBand {
  const value = estimateIntensity(profile);
  if (value < 0.34) return "gentle";
  if (value < 0.62) return "balanced";
  return "intense";
}
