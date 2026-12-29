import type { DriveState } from "@/lib/drive/model";
import { fireSpooky, isSpookyKind } from "@/lib/sound/dsp/spooky";
import { createSirenOverlay, type SirenOverlay } from "@/lib/sound/dsp/siren-overlay";
import {
  createSleighBellsOverlay,
  type SleighBellsOverlay,
} from "@/lib/sound/dsp/sleigh-bells-overlay";
import {
  createChristmasBellsOverlay,
  type ChristmasBellsOverlay,
} from "@/lib/sound/dsp/christmas-bells-recorded";
import { createSleighRunner, type SleighRunner } from "@/lib/sound/dsp/sleigh-runner";
import {
  PRIVATE_JET_AIRFIELD,
  createJetAirfield,
  type AirfieldConfig,
  type JetAirfield,
} from "@/lib/sound/private-jet/airfield";
import {
  FIGHTER_JET_AIRFIELD,
  FIGHTER_JET_ENGINE_GAIN_DB,
} from "@/lib/sound/private-jet/fighter-jet";
import { PRIVATE_JET_TURBOFAN_PROFILE } from "@/lib/sound/profiles";
import { DEFAULT_CABIN_EQ, type CabinEq } from "@/lib/drive/types-extra";
import type { RhythmSpec, SignalSpec, SoundProfile, TextureSpec } from "@/lib/sound/profiles";
import { getProfile } from "@/lib/sound/profiles";
import {
  DEFAULT_LAYER_MIX,
  getEnvironment,
  normalizeMix,
  type EnvironmentPreset,
  type LayerKey,
  type LayerMix,
} from "@/lib/sound/environments";
import { audioRandom, seedAudioRandom } from "@/lib/sound/rng";
import type { SoundSnippet } from "@/lib/sound/snippets";
import { createMasterBus, type MasterBus } from "@/lib/sound/realism/master-bus";
import { ImprovedSynth } from "@/lib/sound/realism/improved-synth";
import {
  loudnessForProfile,
  makeupDbForProfile,
  makeupStageSettings,
} from "@/lib/sound/realism/loudness";
import type {
  DynamicLayerDebugInfo,
  StrategyBuses,
  SynthesisMode,
} from "@/lib/sound/realism/types";
import type { AudioLayerRole } from "@/lib/sound/profile-experience-config";
import { DynamicDriveSynth } from "@/lib/sound/dynamic-drive/synth";
import { supportsDynamicDrive } from "@/lib/powertrain/adapters/profile-map";
import { reportAudioError } from "@/lib/telemetry/crashes";
import { PROFILE_SWITCH_VOLUME_SCALE, STARTUP_VOLUME_SCALE } from "@/lib/sound/perceptual-volume";
import {
  BODY_CHARACTER_SHELF_DB,
  CHARACTER_NEUTRAL,
  SAMPLE_PEAK_CEILING_DBFS,
  SAMPLE_PEAK_CEILING_LINEAR,
  USER_STAGE_CEILING,
  computeUserStageLinearGain,
  createPeakProtectStage,
  linearToDb,
  mildMasterLoadScale,
  type PeakProtectStage,
} from "@/lib/sound/gain-staging";
import { intensityCeiling as intensityCeilingForProfile } from "@/lib/drive/safety";
import { createCalmCabinBed, type CalmCabinBed } from "@/lib/sound/dsp/calm-cabin";
import {
  DEFAULT_MATCH_VOLUME_TO_SPEED_INTENSITY,
  ROAD_LOUDNESS_SHELF_HZ,
  ROAD_LOUDNESS_TAU_SECONDS,
  calmCabinGainLinear,
  roadLoudnessTargets,
  sanitizeRoadLoudnessIntensity,
  smoothRoadSpeedKmh,
  type RoadLoudnessIntensity,
} from "@/lib/sound/road-cabin";
import {
  ensureCombustionWorklet,
  HybridCombustionSynth,
  isCombustionRealismV2Profile,
  type HybridCombustionDiagnostics,
  type RealismEngineMode,
} from "@/lib/sound/realism/v2";
import {
  hybridPerfOptionsFor,
  RESUME_RETRY_INTERVAL_MS,
  START_RESUME_TIMEOUT_MS,
  WORKLET_START_TIMEOUT_MS,
  resumeWithTimeout,
  withTimeout,
} from "@/lib/sound/engine-perf";
import {
  disposeGainNodes,
  effectiveLayerGain,
  engineLayerStackFor,
  scaleStrategyBuses,
} from "@/lib/sound/engine-layers";
import {
  isDriveAudioV3Enabled,
  isRawMechanicalPilotId,
  rawMechanicalPresetFor,
  resolveRawMechanicalQualityTier,
} from "@/lib/sound/realism/v3";
import { isSymphonyProfileId, loadSymphonyPackBuffers, SymphonySynth } from "@/lib/symphony";
import { AdaptiveMusicSynth } from "@/lib/symphony/adaptive";
import { FusionSynth, isFusionProfileId } from "@/lib/fusion";
import { ERA_JOURNEY_ID, EraJourneySynth, type EraJourneyStatus } from "@/lib/sound/era-journey";
import { RetroArcadeSynth, isRetroArcadeProfileId } from "@/lib/sound/retro-arcade";
/** Non-symphony profiles whose sound is the adaptive music engine (genre via genre-store). */
const ADAPTIVE_MUSIC_PROFILE_IDS: ReadonlySet<string> = new Set(["deep-bass-pulse"]);
/** Profiles that keep their own sound and add an adaptive music bed underneath (level = bus gain). */
/**
 * Profiles that reuse another profile's sound unchanged and add an overlay
 * (Police Patrol = American Muscle V8 + siren; Private Jet Oberpfaffenhofen =
 * Ge-Squared O))) + airfield frame; Santa V8 Sleigh = American Muscle V8 + Christmas bells).
 */
/** Santa Christmas Sleigh: carriage gait without the wagon, runners on snow and bells. */
export const SANTA_CHRISTMAS_SLEIGH_ID = "santa-christmas-sleigh";
export type SoundAliasOverlay = "siren" | "jet-airfield" | "sleigh-bells";
export const SOUND_ALIASES: Readonly<
  Record<string, { base: string; overlay: SoundAliasOverlay; engineGainDb?: number }>
> = {
  // Same American Muscle V8 graph + samples (bit-identical with the siren removed),
  // just played louder; the siren sits ~5-10 % of the mix power on top.
  "police-patrol": { base: "american-muscle-v8", overlay: "siren", engineGainDb: 2.5 },
  // Ge-Squared graph + samples unchanged for acceleration and cruise. Parked: the old
  // Private Jet wind bed + wing checks instead of the V8-based idle; take-off turbo whistle.
  "private-jet": { base: "ge-squared", overlay: "jet-airfield" },
  // Santa V8 Sleigh: the American Muscle V8 unchanged in every phase (idle included, same
  // level), with Christmas bells now and then on top.
  "santa-sleigh": { base: "american-muscle-v8", overlay: "sleigh-bells" },
  // Fighter Jet (Turbine Jet): Rocket Car graph unchanged while moving, a bit louder;
  // parked = its own turbofan idle + control-surface checks; take-off afterburner + whistle.
  "turbine-jet": {
    base: "rocket-car",
    overlay: "jet-airfield",
    engineGainDb: FIGHTER_JET_ENGINE_GAIN_DB,
  },
};

/** Airfield frame per aliased aircraft: parked bed profile + take-off / parked layers. */
export function airfieldFor(requested: SoundProfile): {
  bed: SoundProfile;
  config: AirfieldConfig;
} {
  if (requested.id === "turbine-jet") return { bed: requested, config: FIGHTER_JET_AIRFIELD };
  return { bed: PRIVATE_JET_TURBOFAN_PROFILE, config: PRIVATE_JET_AIRFIELD };
}

/**
 * Profiles whose own atmosphere (wind beds + random voice events) must play on
 * every synthesis path. The Improved/Hybrid strategies only render the core
 * sound, so without this the extra layers were silently skipped in the app.
 */
export const ALWAYS_LAYERED_PROFILE_IDS: ReadonlySet<string> = new Set(["dracula-carriage"]);

export const BACKGROUND_MUSIC_LEVELS: Readonly<Record<string, number>> = {
  // v38b: Gothic Night ~65% vs carriage ~45% (music +3.2 dB over carriage stem)
  "dracula-carriage": 6.5,
  // Same rest mix as Dracula Carriage: music leads, the two-stroke stays underneath.
  "bollywood-rickshaw": 6.5,
};
/**
 * Speed boost for the background music: above `onKmh` the music bus ramps to
 * `level` (smooth setTargetAtTime, tau 0.5 s = ~1.5 s to 95 %); it drops back
 * below `offKmh` (hysteresis, no flutter around the threshold). State changes
 * only; nothing is scheduled per frame.
 */
export const BACKGROUND_MUSIC_SPEED_BOOST: Readonly<
  Record<string, { onKmh: number; offKmh: number; level: number; tau: number }>
> = {
  // v41: above 18 km/h Gothic Night ~82 % vs carriage ~18 % (music ~+13 dB over carriage stem)
  "dracula-carriage": { onKmh: 19, offKmh: 17, level: 20, tau: 0.5 },
  "bollywood-rickshaw": { onKmh: 19, offKmh: 17, level: 20, tau: 0.5 },
};
import { isWorldProfileId, WorldSynth } from "@/lib/worlds";
import { fetchSoundAssetManifest } from "@/lib/sound-assets/client-loader";
import { getSharedSampleLoader } from "@/lib/sound/realism/samples";
import { loadRecordedLoopBuffers } from "@/lib/sound/realism/v2/recorded-loops-loader";
import { getRecordedBed, RecordedBed } from "@/lib/sound/recorded-beds";
import { CoyoteV8Synth } from "@/lib/sound/coyote-v8/coyote-synth";
import { coyoteVoicingFor } from "@/lib/sound/coyote-v8/voicing";
import {
  SnowmobileLoopSynth,
  isSnowmobileLoopProfileId,
  type SnowmobileDiagnostics,
} from "@/lib/sound/snowmobile/snowmobile-synth";
import { HorseSnorts, isHorseSnortProfile } from "@/lib/sound/horse-snorts";
import { SleighJingles } from "@/lib/sound/sleigh-jingles";
import { SleighSong } from "@/lib/sound/sleigh-song";
import { HorseWhinnies, isHorseWhinnyProfile } from "@/lib/sound/horse-whinnies";
import { CaravanStreetCalls, isCaravanStreetCallProfile } from "@/lib/sound/caravan-street-calls";
import { DEFAULT_TIMELINE_GAP_FLUSH_MS } from "@/lib/sound/realism/shift-events";
import { resolvePersonalityId } from "@/lib/drive/drivetrain-resolve";
import { getDrivetrainPersonality } from "@/lib/drive/drivetrain-personalities";

export interface MeterReading {
  prePeak: number;
  preRms: number;
  peak: number;
  rms: number;
  headroom: number;
  /** Soft program-compressor reduction (MasterBus), not peak protect. */
  reduction: number;
  compressorReduction: number;
  /** Sample peak at output tap, dBFS. */
  samplePeakDbfs: number;
  /** True when post-protect sample peak is within ~0.5 dB of the declared ceiling. */
  nearCeiling: boolean;
  /** Dev/lab: count of analyser samples at/above the declared ceiling this read. */
  overloadSampleCount: number;
}

export interface SoundGainDiagnostics {
  /** UI slider 0..1 (not the post-perceptual linear gain). */
  userVolume: number;
  profileGain: number;
  loudnessTrim: number;
  loadScale: number;
  outputBoostDb: number;
  bodyCharacter: number;
  mechanicalCharacter: number;
  effectiveMasterTarget: number;
  masterNode: number;
  boostNode: number;
  duck: number;
  body: number;
  accents: number;
  beds: number;
  wet: number;
  profileBusOutput: number;
  samplePeakCeilingDbfs: number;
  peakProtectLookaheadMs: number;
}

interface TextureNode {
  spec: TextureSpec;
  gain: GainNode;
  filter: BiquadFilterNode;
  src: AudioBufferSourceNode;
  panner: StereoPannerNode;
  /** stereo placement phase so beds drift independently */
  phase: number;
  lfo?: { osc: OscillatorNode; gain: GainNode };
  /** extra sources to stop on teardown (siren oscillator) */
  extra?: AudioScheduledSourceNode[];
}

interface RhythmClock {
  spec: RhythmSpec;
  next: number;
  step: number;
}

interface SignalClock {
  spec: SignalSpec;
  next: number;
}

/** One mixable layer: tone shaping, stereo placement, level and reverb send. */
interface LayerChain {
  input: GainNode;
  tone: BiquadFilterNode;
  panner: StereoPannerNode;
  out: GainNode;
  send: GainNode;
  phase: number;
}

interface SnippetVoice {
  snippet: SoundSnippet;
  buffer: AudioBuffer;
  /** next allowed play time, so triggers cannot machine-gun */
  next: number;
  loopSrc?: AudioBufferSourceNode;
}

/**
 * Motion-to-sound synthesis. Every profile consumes the same DriveState but maps
 * it through its own strategy (virtual transmission vs. continuous), layering a
 * tonal core, atmospheric beds, speed-locked rhythms and occasional signatures.
 *
 * Layers run through their own tone, stereo and reverb-send chain, so a driving
 * environment can place and rebalance them live as the drive state changes.
 */
export class SoundEngine {
  private ctx: BaseAudioContext | null = null;
  private master: GainNode | null = null;
  private duck: GainNode | null = null;
  private cabinIn: GainNode | null = null;
  private cabinLow: BiquadFilterNode | null = null;
  private cabinMid: BiquadFilterNode | null = null;
  private cabinHigh: BiquadFilterNode | null = null;
  /** @deprecated Prompt 08 — peak protect replaces DynamicsCompressor-as-limiter. */
  private limiter: DynamicsCompressorNode | null = null;
  private boostGain: GainNode | null = null;
  /** Additive post-boost gain for Match volume to speed. */
  private roadLoudnessGain: GainNode | null = null;
  /** Additive lowshelf after roadLoudnessGain; not the cabin or MasterBus shelf. */
  private roadLoudnessBass: BiquadFilterNode | null = null;
  private calmCabinBed: CalmCabinBed | null = null;
  /** Off until the session applies signed-in, gated prefs. */
  private matchVolumeToSpeed = false;
  private matchVolumeToSpeedIntensity: RoadLoudnessIntensity =
    DEFAULT_MATCH_VOLUME_TO_SPEED_INTENSITY;
  private calmCabin = false;
  private smoothedRoadKmh = 0;
  private lastRoadSpeedMs = 0;
  private roadCabinLastTime = 0;
  /** Catalog loudness makeup (non-engine profiles) after the user-volume stage. */
  private makeupGain: GainNode | null = null;
  private makeupLimiter: DynamicsCompressorNode | null = null;
  private peakProtect: PeakProtectStage | null = null;
  private analyser: AnalyserNode | null = null;
  private meterBuffer: Float32Array<ArrayBuffer> | null = null;
  private preAnalyser: AnalyserNode | null = null;
  private preMeterBuffer: Float32Array<ArrayBuffer> | null = null;
  private body: GainNode | null = null;
  private accents: GainNode | null = null;
  private beds: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private layers: Partial<Record<LayerKey, LayerChain>> = {};
  private reverb: ConvolverNode | null = null;
  private reverbDamp: BiquadFilterNode | null = null;
  private wet: GainNode | null = null;
  private environment: EnvironmentPreset = getEnvironment(null);
  private mix: LayerMix = DEFAULT_LAYER_MIX;
  private snippets: SnippetVoice[] = [];
  private snippetToken = 0;
  private lastThrottle = 0;
  private lastRegen = 0;
  private voices: { osc: OscillatorNode; gain: GainNode; ratio: number }[] = [];
  private noise: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private lfo: { osc: OscillatorNode; gain: GainNode } | null = null;
  private textures: TextureNode[] = [];
  private rhythms: RhythmClock[] = [];
  private signals: SignalClock[] = [];
  private profile: SoundProfile | null = null;
  private musicBoosted = false;
  /** Stable per-interpretation seed (Journey Replay passes its saved seed). */
  private experienceSeed = 1;
  /** UI master volume 0..1 (perceptual curve applied in computeUserStageLinearGain). */
  private volume = 0.35;
  /** per-profile balance gain, 0.4..1.6 */
  private profileGain = 1;
  private outputBoostDb = 0;
  private bodyCharacter = CHARACTER_NEUTRAL;
  private mechanicalCharacter = CHARACTER_NEUTRAL;
  private lastLoadScale = 1;
  private lastMasterTarget = 0;
  /** Pre-boost intensity-band ceiling. */
  static readonly MAX_GAIN = USER_STAGE_CEILING;
  private intensityCeiling = USER_STAGE_CEILING;
  private cabinEq: CabinEq = DEFAULT_CABIN_EQ;
  private cabinLowNeutralDb = 0;
  private duckAmount = 1;
  private renderTime: number | null = null;
  private interruptHandler: (() => void) | null = null;
  private whiteBuffer: AudioBuffer | null = null;
  private pinkBuffer: AudioBuffer | null = null;
  private swapTimer: ReturnType<typeof setTimeout> | null = null;
  /** True while a crossfade rebuild is in flight; skip per-frame updates. */
  private swapping = false;
  /** Latest-wins token for rapid Sound Profile switches. */
  private swapGeneration = 0;
  /** Original (legacy) vs improved multi-layer realism path. */
  private synthesisMode: SynthesisMode = "improved";
  private improved: ImprovedSynth | null = null;
  private experienceTuningEnabled = true;
  private dynamicDriveEnabled = false;
  /** Premium transient tier for Realism V2 (demo / Drive+). Core shifts always render. */
  private advancedTransientsEnabled = true;
  private dynamicDrive: DynamicDriveSynth | null = null;
  private symphony: AdaptiveMusicSynth | SymphonySynth | null = null;
  private backgroundMusic: AdaptiveMusicSynth | null = null;
  private overlayKind: SoundAliasOverlay | null = null;
  /** Profile as the user picked it (keeps aliases like police-patrol so rebuilds keep the overlay). */
  private requestedProfile: SoundProfile | null = null;
  private siren: SirenOverlay | null = null;
  private sleighBells: SleighBellsOverlay | null = null;
  private christmasBells: ChristmasBellsOverlay | null = null;
  private sleighRunner: SleighRunner | null = null;
  private sleighJingles: SleighJingles | null = null;
  private sleighSong: SleighSong | null = null;
  private jetAirfield: JetAirfield | null = null;
  private fusion: FusionSynth | null = null;
  private eraJourney: EraJourneySynth | null = null;
  private routedVoice = false;
  private world: WorldSynth | null = null;
  private retroArcade: RetroArcadeSynth | null = null;
  /** Dev A/B: current engine vs Realism V2. Default v2 for combustion when eligible. */
  private realismEngine: RealismEngineMode = "v2";
  private hybrid: HybridCombustionSynth | null = null;
  /** American Muscle V8 (and Police Patrol): pre-rendered Coyote loop bank, no live synth. */
  private coyote: CoyoteV8Synth | null = null;
  /** Audio context that already got the V8 startup: rebuilds (settings, stops) never replay it. */
  private coyoteStartupCtx: BaseAudioContext | null = null;
  /** Snowmobile: pre-rendered CVT loop bank (the live strategy is the fallback). */
  private snowmobile: SnowmobileLoopSynth | null = null;
  /** Secondary engine synths mixed under the requested profile (e.g. Big Twin under Muscle V8). */
  private hybridLayers: HybridCombustionSynth[] = [];
  private layerGainNodes: GainNode[] = [];
  /** Lab/A-B: when false, PROFILE_ENGINE_LAYERS is ignored so unlayered baselines can be rendered. */
  private engineLayersEnabled = true;
  private profileBus: MasterBus | null = null;
  private hybridLoadController: AbortController | null = null;
  /** hard ceiling applied before the limiter so no profile can spike */

  setSynthesisMode(mode: SynthesisMode) {
    if (this.synthesisMode === mode) return;
    this.synthesisMode = mode;
    if (this.profile) this.setProfile(this.requestedProfile ?? this.profile, true);
  }

  getSynthesisMode() {
    return this.synthesisMode;
  }

  /** Dev/offline A/B: bypasses the portfolio phase mixer without changing public profiles. */
  setExperienceTuningEnabled(enabled: boolean) {
    this.experienceTuningEnabled = enabled;
    this.improved?.setExperienceEnabled(enabled);
  }

  /** Dev-only: Current Engine vs Realism V2. Not a customer setting. */
  setRealismEngine(mode: RealismEngineMode) {
    if (this.realismEngine === mode) return;
    this.realismEngine = mode;
    if (this.profile) this.setProfile(this.requestedProfile ?? this.profile, true);
  }

  getRealismEngine(): RealismEngineMode {
    return this.realismEngine;
  }

  /** Dev/lab: disable profile engine layers (used for before/after loudness renders). */
  setEngineLayersEnabled(enabled: boolean) {
    if (this.engineLayersEnabled === enabled) return;
    this.engineLayersEnabled = enabled;
    if (this.profile) this.setProfile(this.requestedProfile ?? this.profile, true);
  }

  getEngineLayersEnabled() {
    return this.engineLayersEnabled;
  }

  getEngineLayerDiagnostics() {
    return this.hybridLayers.map((synth) => synth.getDiagnostics());
  }

  /** Car-browser perf tuning on the active hybrid engine and its layers (null = untouched). */
  getEnginePerfDiagnostics() {
    return {
      primary: this.hybrid?.getPerfOptions() ?? null,
      layers: this.hybridLayers.map((synth) => synth.getPerfOptions()),
    };
  }

  /** American Muscle V8 loop bank state (null when another engine is active). */
  getCoyoteDiagnostics() {
    return this.coyote?.getDiagnostics() ?? null;
  }

  getSnowmobileDiagnostics(): SnowmobileDiagnostics | null {
    return this.snowmobile?.getDiagnostics() ?? null;
  }

  getHybridCombustionDiagnostics(): HybridCombustionDiagnostics | null {
    return this.hybrid?.getDiagnostics() ?? null;
  }

  setDynamicDriveEnabled(enabled: boolean) {
    if (this.dynamicDriveEnabled === enabled) return;
    this.dynamicDriveEnabled = enabled;
    if (this.profile) this.setProfile(this.requestedProfile ?? this.profile, true);
  }

  getDynamicDriveEnabled() {
    return this.dynamicDriveEnabled;
  }

  /**
   * Drive+ Dynamic Drive extras: rev-match blips, overrun pops, turbo flutter / wastegate.
   * Core upshift / downshift mechanics always render once gears are active.
   */
  setAdvancedTransientsEnabled(enabled: boolean) {
    if (this.advancedTransientsEnabled === enabled) return;
    this.advancedTransientsEnabled = enabled;
    this.hybrid?.setAdvancedTransientsEnabled(enabled);
    this.coyote?.setAdvancedTransientsEnabled(enabled);
    this.snowmobile?.setAdvancedTransientsEnabled(enabled);
  }

  getAdvancedTransientsEnabled() {
    return this.advancedTransientsEnabled;
  }

  private shiftIntensity = 0.72;

  /** Mechanical shift intensity 0..1 — not master volume (Prompt 06). */
  setShiftIntensity(value: number) {
    this.shiftIntensity = Math.min(1, Math.max(0, value));
    this.hybrid?.setShiftIntensity(this.shiftIntensity);
    this.coyote?.setShiftIntensity(this.shiftIntensity / 0.72);
  }

  getShiftIntensity() {
    return this.shiftIntensity;
  }

  /** After suspend/resume — discard overdue shift sequence events. */
  notifyAudioTimelineGap(gapMs: number) {
    this.hybrid?.notifyAudioTimelineGap(gapMs);
    for (const layer of this.hybridLayers) layer.notifyAudioTimelineGap(gapMs);
  }

  /** The strategy that actually owns the current graph, not merely an enabled setting. */
  getActiveBackend(): string {
    if (this.fusion) return "fusion";
    if (this.symphony) return "symphony";
    if (this.world) return "world";
    if (this.retroArcade) return "retro-arcade";
    if (this.coyote) return "coyote-loop-bank";
    if (this.snowmobile && !this.improved) return "snowmobile-loop-bank";
    if (this.hybrid) {
      const diag = this.hybrid.getDiagnostics();
      const prefix = diag.realismEngine === "v3" ? "realism-v3" : "realism-v2";
      return `${prefix}-${diag.excitationMode}`;
    }
    if (this.dynamicDrive) return "dynamic-drive";
    if (this.improved) return "improved";
    return this.ctx ? "legacy" : "stopped";
  }

  getGainDiagnostics(): SoundGainDiagnostics {
    return {
      userVolume: this.volume,
      profileGain: this.profileGain,
      loudnessTrim: this.profile ? loudnessForProfile(this.profile.id) : 1,
      loadScale: this.lastLoadScale,
      outputBoostDb: this.outputBoostDb,
      bodyCharacter: this.bodyCharacter,
      mechanicalCharacter: this.mechanicalCharacter,
      effectiveMasterTarget: this.lastMasterTarget,
      masterNode: this.master?.gain.value ?? 0,
      boostNode: this.boostGain?.gain.value ?? 1,
      duck: this.duck?.gain.value ?? 0,
      body: this.layers.body?.out.gain.value ?? 0,
      accents: this.layers.accents?.out.gain.value ?? 0,
      beds: this.layers.beds?.out.gain.value ?? 0,
      wet: this.wet?.gain.value ?? 0,
      profileBusOutput: this.profileBus?.output.gain.value ?? 0,
      samplePeakCeilingDbfs: SAMPLE_PEAK_CEILING_DBFS,
      peakProtectLookaheadMs: this.peakProtect?.lookaheadMs ?? 0,
    };
  }

  getDynamicDriveDebug(): DynamicLayerDebugInfo[] {
    return this.dynamicDrive?.getDebugInfo() ?? [];
  }

  getSymphonyDiagnostics(audioTime?: number) {
    if (!this.symphony) return null;
    const t = audioTime ?? this.now();
    return this.symphony.getDiagnosticsAt(t);
  }

  getSymphonyEnergy() {
    return (
      this.symphony?.getEnergy() ?? this.fusion?.getEnergy() ?? this.world?.getEnergy() ?? null
    );
  }

  getFusionDiagnostics() {
    return this.fusion?.getDiagnostics() ?? null;
  }

  setFusionMix(mix: number) {
    this.fusion?.setMix(mix, this.now());
  }

  setFusionHarmonicResonance(depth: number) {
    this.fusion?.setHarmonicResonance(depth, this.now());
  }

  getEraJourneyStatus(): EraJourneyStatus | null {
    return this.eraJourney?.snapshot() ?? null;
  }

  getWorldDiagnostics() {
    return this.world?.getDiagnostics() ?? null;
  }

  /** Test/debug visibility for proving interpretation switches release old graphs. */
  getResourceDiagnostics() {
    return {
      contextActive: Boolean(this.ctx),
      oscillatorVoices: this.voices.length,
      textureVoices: this.textures.length,
      snippetVoices: this.snippets.length,
      strategyCount: [
        this.improved,
        this.dynamicDrive,
        this.symphony,
        this.fusion,
        this.eraJourney,
        this.world,
        this.hybrid,
        this.snowmobile,
      ].filter(Boolean).length,
      engineLayerCount: this.hybridLayers.length,
    };
  }

  listImprovedLayers() {
    if (this.hybrid) {
      return this.hybrid.listLayers();
    }
    if (this.dynamicDrive) {
      return this.dynamicDrive.listLayers().map((l) => ({ ...l, triggerable: false }));
    }
    return this.improved?.listLayers() ?? [];
  }

  setImprovedLayerMuted(id: string, muted: boolean) {
    this.hybrid?.setLayerMuted(id, muted);
    this.improved?.setLayerMuted(id, muted);
  }

  setImprovedLayerSolo(id: string | null) {
    this.hybrid?.setSolo(id);
    this.improved?.setSolo(id);
  }

  setIsolationRoleMuted(role: AudioLayerRole, muted: boolean) {
    this.hybrid?.setRoleMuted(role, muted);
    this.improved?.setRoleMuted(role, muted);
  }

  triggerImprovedLayer(id: string) {
    this.improved?.triggerLayer(id);
  }

  get running() {
    return this.ctx !== null;
  }

  /** Per-profile balance so profiles sit at the same perceived level. */
  setProfileGain(gain: number) {
    this.profileGain = Math.min(1.6, Math.max(0.2, gain));
    this.applyUserStageGain(0.25, PROFILE_SWITCH_VOLUME_SCALE);
  }

  /** Optional output boost 0..+6 dB (peak protect absorbs excess; does not raise car hardware volume). */
  setOutputBoostDb(db: number) {
    this.outputBoostDb = Math.min(6, Math.max(0, Number.isFinite(db) ? db : 0));
    const t = this.now();
    if (this.boostGain) {
      const linear = 10 ** (this.outputBoostDb / 20);
      if (linear <= 0) this.boostGain.gain.setValueAtTime(0, t);
      else this.boostGain.gain.setTargetAtTime(linear, t, 0.08);
    }
    this.applyUserStageGain(0.12);
  }

  getOutputBoostDb() {
    return this.outputBoostDb;
  }

  /**
   * Advanced identity-preserving character (0..1, 0.5 = authored).
   * Body: lowshelf offset. Mechanical: hybrid mechanical bus + MasterBus presence.
   */
  setCharacterFeel(body: number, mechanical: number) {
    this.bodyCharacter = Math.min(1, Math.max(0, Number.isFinite(body) ? body : CHARACTER_NEUTRAL));
    this.mechanicalCharacter = Math.min(
      1,
      Math.max(0, Number.isFinite(mechanical) ? mechanical : CHARACTER_NEUTRAL),
    );
    this.hybrid?.setCharacterFeel(this.bodyCharacter, this.mechanicalCharacter);
    for (const layer of this.hybridLayers)
      layer.setCharacterFeel(this.bodyCharacter, this.mechanicalCharacter);
    this.applyCharacterToGraph();
  }

  private applyCharacterToGraph() {
    const t = this.now();
    const bodyOffset = (this.bodyCharacter - CHARACTER_NEUTRAL) * 2 * BODY_CHARACTER_SHELF_DB;
    const lowTarget = this.cabinEq.low + bodyOffset;
    this.cabinLow?.gain.setTargetAtTime(lowTarget, t, 0.12);
    const presence = this.mechanicalCharacter;
    this.profileBus?.setPresence(presence, t);
  }

  /** Linear gain into peak-protect (may be 0 for silence). */
  private computeMasterLinear(): number {
    const aliasDb = this.requestedProfile
      ? (SOUND_ALIASES[this.requestedProfile.id]?.engineGainDb ?? 0)
      : 0;
    const trim = (this.profile ? loudnessForProfile(this.profile.id) : 1) * 10 ** (aliasDb / 20);
    const ceiling = this.profile
      ? Math.min(this.intensityCeiling, intensityCeilingForProfile(this.profile))
      : this.intensityCeiling;
    return computeUserStageLinearGain({
      uiVolume: this.volume,
      profileGain: this.profileGain,
      loudnessTrim: trim,
      outputBoostDb: 0, // boost is a separate GainNode after master
      loadScale: this.lastLoadScale,
      intensityCeiling: ceiling,
    });
  }

  private applyUserStageGain(timeConstant = 0.12, scale = 1) {
    if (!this.ctx || !this.master) return;
    const linear = this.computeMasterLinear() * scale;
    this.lastMasterTarget = linear;
    const t = this.now();
    this.applyCatalogMakeup(t);
    if (linear <= 0) {
      this.master.gain.setValueAtTime(0, t);
      return;
    }
    this.master.gain.setTargetAtTime(linear, t, Math.max(0.04, timeConstant));
  }

  private appliedMakeupDb: number | null = null;

  private applyCatalogMakeup(t: number) {
    if (!this.makeupGain || !this.makeupLimiter) return;
    const db = this.profile ? makeupDbForProfile(this.profile.id) : 0;
    if (db === this.appliedMakeupDb) return;
    const first = this.appliedMakeupDb === null;
    this.appliedMakeupDb = db;
    const stage = makeupStageSettings(db);
    const linear = 10 ** (stage.gainDb / 20);
    if (first) this.makeupGain.gain.setValueAtTime(linear, t);
    else this.makeupGain.gain.setTargetAtTime(linear, t, 0.15);
    this.makeupLimiter.threshold.setValueAtTime(stage.thresholdDb, t);
    this.makeupLimiter.ratio.setValueAtTime(stage.ratio, t);
  }

  private now() {
    if (this.renderTime !== null) return this.renderTime;
    return this.ctx?.currentTime ?? 0;
  }

  setIntensityCeiling(value: number) {
    this.intensityCeiling = Math.min(SoundEngine.MAX_GAIN, Math.max(0.2, value));
    this.applyUserStageGain(0.12);
  }

  setCabinEq(eq: CabinEq) {
    this.cabinEq = eq;
    this.cabinLowNeutralDb = eq.low;
    const t = this.now();
    this.cabinMid?.gain.setTargetAtTime(eq.mid, t, 0.08);
    this.cabinHigh?.gain.setTargetAtTime(eq.high, t, 0.08);
    this.applyCharacterToGraph();
  }

  setDuck(amount: number) {
    this.duckAmount = Math.max(0.05, Math.min(1, amount));
    if (this.ctx && this.duck) {
      this.duck.gain.setTargetAtTime(this.duckAmount, this.now(), 0.08);
    }
  }

  setRenderTime(time: number | null) {
    this.renderTime = time;
  }

  onInterrupt(handler: () => void) {
    this.interruptHandler = handler;
    this.live()?.addEventListener("statechange", this.onStateChange);
  }

  private live(): AudioContext | null {
    const ctx = this.ctx;
    return ctx && ctx instanceof AudioContext ? ctx : null;
  }

  private onStateChange = () => {
    if (this.live()?.state === "interrupted") this.interruptHandler?.();
  };

  /** True between fadeAndSuspend() and resumeFromIdle(): the session parked the audio. */
  private intentionalSuspend = false;
  private lastResumeAttemptMs = 0;
  private gestureResumeCleanup: (() => void) | null = null;

  /**
   * Car browsers can suspend the context (audio focus, Bluetooth source switch) or leave a
   * start-up resume() pending. Retry about once a second while a drive wants sound.
   */
  private resumeIfUnexpectedlySuspended() {
    const ctx = this.live();
    if (!ctx || this.routedVoice || this.intentionalSuspend || ctx.state !== "suspended") return;
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (now - this.lastResumeAttemptMs < RESUME_RETRY_INTERVAL_MS) return;
    this.lastResumeAttemptMs = now;
    ctx.resume().catch(() => undefined);
    this.armGestureResume(ctx);
  }

  /** Resume on the next tap / key press (user activation lets resume() through). */
  private armGestureResume(ctx: BaseAudioContext) {
    if (this.gestureResumeCleanup || typeof window === "undefined") return;
    if (!(ctx instanceof AudioContext)) return;
    const events = ["pointerdown", "touchend", "keydown", "click"] as const;
    const onGesture = () => {
      if (this.ctx !== ctx || ctx.state === "closed") {
        cleanup();
        return;
      }
      if (ctx.state === "running") {
        cleanup();
        return;
      }
      if (!this.intentionalSuspend) ctx.resume().then(cleanup, () => undefined);
    };
    const onState = () => {
      if (ctx.state === "running" || ctx.state === "closed") cleanup();
    };
    const cleanup = () => {
      for (const type of events) window.removeEventListener(type, onGesture, true);
      ctx.removeEventListener("statechange", onState);
      if (this.gestureResumeCleanup === cleanup) this.gestureResumeCleanup = null;
    };
    for (const type of events) window.addEventListener(type, onGesture, true);
    ctx.addEventListener("statechange", onState);
    this.gestureResumeCleanup = cleanup;
  }

  /** Fade master to silence (~80 ms) then suspend, so idle never clicks. */
  async fadeAndSuspend() {
    const ctx = this.live();
    if (!ctx || !this.master) return;
    const t = this.now();
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setValueAtTime(Math.max(0.0001, this.master.gain.value), t);
    this.master.gain.linearRampToValueAtTime(0.0001, t + 0.08);
    await new Promise((r) => setTimeout(r, 90));
    this.intentionalSuspend = true;
    if (ctx.state === "running") await ctx.suspend();
  }

  /** Resume after idle with the same soft ramp as startup. */
  async resumeFromIdle() {
    const ctx = this.live();
    if (!ctx || !this.master) return;
    // Treat resume as a timeline gap so overdue shift events never burst-fire.
    this.notifyAudioTimelineGap(DEFAULT_TIMELINE_GAP_FLUSH_MS * 3);
    this.intentionalSuspend = false;
    // A resume() outside a user gesture can stay pending forever: never block on it.
    if (ctx.state !== "running" && !(await resumeWithTimeout(ctx, START_RESUME_TIMEOUT_MS))) {
      this.armGestureResume(ctx);
    }
    const t = ctx.currentTime;
    this.lastLoadScale = 1;
    const target = this.computeMasterLinear() * STARTUP_VOLUME_SCALE;
    this.lastMasterTarget = target;
    this.master.gain.setValueAtTime(0, t);
    if (target <= 0) this.master.gain.setValueAtTime(0, t);
    else this.master.gain.setTargetAtTime(target, t, 0.25);
  }

  async start(
    profile: SoundProfile,
    options?: {
      /** @deprecated The shared app chime is no longer played. */
      signature?: boolean | undefined;
      environmentId?: string | undefined;
      mix?: LayerMix | undefined;
      snippets?: SoundSnippet[] | undefined;
      context?: AudioContext | OfflineAudioContext | undefined;
      seed?: number | undefined;
    },
  ) {
    if (typeof options?.seed === "number") {
      this.experienceSeed = options.seed >>> 0;
      seedAudioRandom(this.experienceSeed);
    } else {
      this.experienceSeed = Date.now() & 0xffff;
    }
    if (this.ctx) {
      this.setProfile(profile);
      return;
    }
    const ctx = options?.context ?? new AudioContext({ latencyHint: "playback" });
    this.intentionalSuspend = false;
    if (ctx instanceof AudioContext && ctx.state !== "running") {
      // resume() outside a user gesture can stay pending forever (no error, no sound, drive
      // stuck on "starting"). Build the graph anyway and resume on the next tap / frame.
      const running = await resumeWithTimeout(ctx, START_RESUME_TIMEOUT_MS);
      if (!running) this.armGestureResume(ctx);
    }
    this.ctx = ctx;
    // Prefetch combustion worklet for Realism V2 (safe no-op if unavailable). A stalled
    // module fetch (weak in-car LTE) must not block the start: continue on the tonal
    // fallback and rebuild onto the worklet as soon as it arrives.
    const worklet = ensureCombustionWorklet(ctx);
    const workletReady = await withTimeout(worklet, WORKLET_START_TIMEOUT_MS);
    if (workletReady === null) {
      void worklet.then((ok) => {
        if (!ok || this.ctx !== ctx || !this.hybrid) return;
        if (this.hybrid.getDiagnostics().excitationMode === "worklet") return;
        const current = this.requestedProfile ?? this.profile;
        if (current) this.setProfile(current, true);
      });
    }

    this.initialiseGraph(ctx, profile, options, ctx.destination);
  }

  /** Internal composite voice: shares a parent context, never resumes, closes or outputs directly. */
  startRoutedVoice(
    ctx: BaseAudioContext,
    profile: SoundProfile,
    destination: AudioNode,
    seed: number,
  ) {
    if (this.ctx) throw new Error("Routed voice already active");
    this.routedVoice = true;
    this.ctx = ctx;
    this.experienceSeed = seed >>> 0;
    this.volume = 1;
    try {
      this.initialiseGraph(ctx, profile, undefined, destination);
    } catch (error) {
      this.releaseGraph();
      throw error;
    }
  }

  private initialiseGraph(
    ctx: BaseAudioContext,
    profile: SoundProfile,
    options:
      | {
          environmentId?: string | undefined;
          mix?: LayerMix | undefined;
          snippets?: SoundSnippet[] | undefined;
        }
      | undefined,
    destination: AudioNode,
  ) {
    this.environment = getEnvironment(options?.environmentId ?? profile.environmentId);
    this.mix = normalizeMix(options?.mix ?? profile.mix);

    // Prompt 08 gain path:
    // layers → cabin EQ → MasterBus (sat/EQ/gentle program) → user volume
    // → optional boost → Match volume to speed (gain + lowshelf) → peak protect
    // (−1 dBFS sample) → duck → destination.
    // DynamicsCompressorNode is not used as a brickwall limiter.
    // Calm cabin is mixed at cabinIn so it follows user volume and peak protect.
    const duck = ctx.createGain();
    duck.gain.value = 1;
    duck.connect(destination);

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.6;
    duck.connect(analyser);

    const preAnalyser = ctx.createAnalyser();
    preAnalyser.fftSize = 1024;
    preAnalyser.smoothingTimeConstant = 0.6;

    const peakProtect = createPeakProtectStage(ctx, duck);
    preAnalyser.connect(peakProtect.input);

    const roadLoudnessGain = ctx.createGain();
    roadLoudnessGain.gain.value = 1;
    const roadLoudnessBass = ctx.createBiquadFilter();
    roadLoudnessBass.type = "lowshelf";
    roadLoudnessBass.frequency.value = ROAD_LOUDNESS_SHELF_HZ;
    roadLoudnessBass.gain.value = 0;
    roadLoudnessGain.connect(roadLoudnessBass);
    roadLoudnessBass.connect(preAnalyser);

    const boostGain = ctx.createGain();
    boostGain.gain.value = 10 ** (this.outputBoostDb / 20);
    boostGain.connect(roadLoudnessGain);

    // Catalog makeup: PROFILE_LOUDNESS trims are capped by the user-stage ceiling,
    // so quiet non-engine sounds could never reach -16 LUFS. Makeup is applied
    // after the ceiling, with a fast peak limiter that is only engaged (ratio > 1)
    // when the profile receives more than MAKEUP_LIMITER_ENGAGE_DB of makeup. Engines have 0 dB.
    const makeupLimiter = ctx.createDynamicsCompressor();
    makeupLimiter.threshold.value = 0;
    makeupLimiter.knee.value = 0;
    makeupLimiter.ratio.value = 1;
    makeupLimiter.attack.value = 0.001;
    makeupLimiter.release.value = 0.12;
    makeupLimiter.connect(boostGain);
    const makeupGain = ctx.createGain();
    makeupGain.gain.value = 1;
    makeupGain.connect(makeupLimiter);
    this.makeupGain = makeupGain;
    this.makeupLimiter = makeupLimiter;

    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(makeupGain);

    const cabinIn = ctx.createGain();
    const cabinLow = ctx.createBiquadFilter();
    cabinLow.type = "lowshelf";
    cabinLow.frequency.value = 120;
    cabinLow.gain.value = this.cabinEq.low;
    const cabinMid = ctx.createBiquadFilter();
    cabinMid.type = "peaking";
    // Center mid for cabin/phone presence rather than nasal 1 kHz only.
    cabinMid.frequency.value = 900;
    cabinMid.Q.value = 0.85;
    cabinMid.gain.value = this.cabinEq.mid;
    const cabinHigh = ctx.createBiquadFilter();
    cabinHigh.type = "highshelf";
    cabinHigh.frequency.value = 3500;
    cabinHigh.gain.value = this.cabinEq.high;
    cabinIn.connect(cabinLow);
    cabinLow.connect(cabinMid);
    cabinMid.connect(cabinHigh);
    // Soft saturation → EQ → gentle program compressor after cabin shelves, before user volume.
    const profileBus = createMasterBus(ctx, master);
    cabinHigh.connect(profileBus.input);
    this.profileBus = profileBus;
    this.peakProtect = peakProtect;
    this.boostGain = boostGain;
    this.roadLoudnessGain = roadLoudnessGain;
    this.roadLoudnessBass = roadLoudnessBass;

    // Shared space: one convolver fed by per-layer sends.
    const reverb = ctx.createConvolver();
    reverb.buffer = this.buildImpulse(ctx, this.environment);
    const reverbDamp = ctx.createBiquadFilter();
    reverbDamp.type = "lowpass";
    reverbDamp.frequency.value = 12000 - this.environment.damping * 9000;
    const wet = ctx.createGain();
    wet.gain.value = this.environment.wet;
    reverb.connect(reverbDamp);
    reverbDamp.connect(wet);
    wet.connect(master);

    const makeLayer = (key: LayerKey, phase: number): LayerChain => {
      const input = ctx.createGain();
      input.gain.value = 1;
      const tone = ctx.createBiquadFilter();
      tone.type = "highshelf";
      tone.frequency.value = 900;
      tone.gain.value = 0;
      const panner = ctx.createStereoPanner();
      const out = ctx.createGain();
      out.gain.value = this.mix[key].volume;
      const send = ctx.createGain();
      send.gain.value = this.mix[key].wet;
      input.connect(tone);
      tone.connect(panner);
      panner.connect(out);
      out.connect(cabinIn);
      out.connect(send);
      send.connect(reverb);
      return { input, tone, panner, out, send, phase };
    };

    const bodyLayer = makeLayer("body", 0);
    const accentsLayer = makeLayer("accents", 2.1);
    const bedsLayer = makeLayer("beds", 4.2);
    this.layers = { body: bodyLayer, accents: accentsLayer, beds: bedsLayer };

    const body = bodyLayer.input;
    const accents = accentsLayer.input;
    const beds = bedsLayer.input;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 300;
    filter.Q.value = 1.2;
    filter.connect(body);

    this.limiter = null;
    this.analyser = analyser;
    this.meterBuffer = new Float32Array(analyser.fftSize);
    this.preAnalyser = preAnalyser;
    this.preMeterBuffer = new Float32Array(preAnalyser.fftSize);
    this.master = master;
    this.duck = duck;
    this.cabinIn = cabinIn;
    this.cabinLow = cabinLow;
    this.cabinMid = cabinMid;
    this.cabinHigh = cabinHigh;
    this.reverb = reverb;
    this.reverbDamp = reverbDamp;
    this.wet = wet;
    this.body = body;
    this.accents = accents;
    this.beds = beds;
    this.filter = filter;

    this.applyMix();
    this.applyRoadCabin(this.lastRoadSpeedMs);
    if (options?.snippets) void this.setSnippets(options.snippets);

    this.setProfile(profile);
    this.applyCharacterToGraph();
    // Go straight to the selected sound. The Coyote graph has its own crank
    // and ignition, so let it come in promptly without laying a cue over it.
    const mechanicalStart = this.coyote !== null;
    const fadeAt = ctx.currentTime + (mechanicalStart ? 0 : 0.05);
    master.gain.setValueAtTime(0, ctx.currentTime);
    const startupTarget = this.computeMasterLinear() * STARTUP_VOLUME_SCALE;
    this.lastMasterTarget = startupTarget;
    if (startupTarget <= 0) master.gain.setValueAtTime(0, fadeAt);
    else master.gain.setTargetAtTime(startupTarget, fadeAt, mechanicalStart ? 0.08 : 0.55);
    this.fireSnippets("start", ctx.currentTime + 0.25);
  }

  /* ------------------------------------------------------- space and mixer */

  /**
   * Synthesised impulse response: an exponentially decaying noise tail whose
   * length and colour follow the environment, so each preset sits in a
   * believable space without shipping audio files.
   */
  private buildImpulse(ctx: BaseAudioContext, env: EnvironmentPreset) {
    const length = Math.max(1, Math.floor(ctx.sampleRate * env.size));
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    const decay = 2.2 + env.damping * 3.5;
    for (let c = 0; c < 2; c += 1) {
      const data = buffer.getChannelData(c);
      let last = 0;
      for (let i = 0; i < length; i += 1) {
        const t = i / length;
        // low-passed noise gives a warmer, less metallic tail
        const white = audioRandom() * 2 - 1;
        last = last + (white - last) * (1 - env.damping * 0.85);
        const spread = 1 + (c === 0 ? -env.spread : env.spread) * 0.08;
        data[i] = last * Math.pow(1 - t, decay) * spread;
      }
    }
    return buffer;
  }

  /** Swaps the driving environment: space, damping and layer balance. */
  setEnvironment(id: string) {
    const env = getEnvironment(id);
    this.environment = env;
    const ctx = this.ctx;
    if (!ctx) return;
    if (this.reverb) this.reverb.buffer = this.buildImpulse(ctx, env);
    this.reverbDamp?.frequency.setTargetAtTime(12000 - env.damping * 9000, ctx.currentTime, 0.3);
    this.wet?.gain.setTargetAtTime(env.wet, ctx.currentTime, 0.4);
    this.applyMix();
  }

  /** Per-layer volume, tone tilt and reverb send from the Studio mixer. */
  setMix(mix: LayerMix) {
    this.mix = normalizeMix(mix);
    this.applyMix();
  }

  private applyMix() {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    (Object.keys(this.layers) as LayerKey[]).forEach((key) => {
      const chain = this.layers[key];
      if (!chain) return;
      const setting = this.mix[key];
      const balance = this.environment.balance[key];
      const texture = key === "beds" ? (this.environment.textureScale ?? 1) : 1;
      chain.out.gain.setTargetAtTime(Math.max(0.0001, setting.volume * balance * texture), t, 0.25);
      chain.tone.gain.setTargetAtTime((setting.tone - 1) * 12, t, 0.25);
      chain.send.gain.setTargetAtTime(setting.wet, t, 0.3);
    });
  }

  /**
   * Moves the layers gently across the stereo field and rebalances them from
   * the drive state, which is what makes each bed feel like it belongs to the
   * space rather than sitting flat in the middle.
   */
  private updateSpace(state: DriveState, t: number) {
    const env = this.environment;
    const motion = Math.min(1, (state.speed * 3.6) / 90);
    const lift: Record<LayerKey, number> = {
      body: 1 + state.throttle * env.motion.bodyByThrottle,
      beds: (1 + motion * env.motion.bedsBySpeed) * (env.textureScale ?? 1),
      accents: 1 + state.throttle * env.motion.accentsByThrottle,
    };
    (Object.keys(this.layers) as LayerKey[]).forEach((key) => {
      const chain = this.layers[key];
      if (!chain) return;
      const setting = this.mix[key];
      chain.out.gain.setTargetAtTime(
        Math.max(0.0001, setting.volume * env.balance[key] * lift[key]),
        t,
        0.3,
      );
      const drift = Math.sin(t * 0.13 + chain.phase) * env.spread;
      chain.panner.pan.setTargetAtTime(
        Math.max(-1, Math.min(1, key === "body" ? drift * 0.2 : drift * 0.6)),
        t,
        0.4,
      );
    });

    if (this.wet) {
      const wetTarget = Math.max(
        0,
        Math.min(1, env.wet + motion * env.motion.wetBySpeed + state.regen * env.motion.wetByRegen),
      );
      this.wet.gain.setTargetAtTime(wetTarget, t, 0.35);
    }
  }

  /* -------------------------------------------------------------- snippets */

  /** Decodes user recordings/uploads and maps them to their driving states. */
  async setSnippets(list: SoundSnippet[]) {
    const ctx = this.ctx;
    const token = (this.snippetToken += 1);
    this.stopSnippetBeds();
    if (!ctx) {
      this.snippets = [];
      return;
    }
    const voices: SnippetVoice[] = [];
    for (const snippet of list) {
      try {
        const res = await fetch(snippet.dataUrl);
        const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
        voices.push({ snippet, buffer, next: 0 });
      } catch {
        /* unreadable snippet: skip it rather than break the drive */
      }
    }
    if (token !== this.snippetToken || !this.ctx) return;
    this.snippets = voices;
    voices
      .filter((v) => v.snippet.trigger === "bed")
      .forEach((voice) => this.startSnippetBed(voice));
  }

  private startSnippetBed(voice: SnippetVoice) {
    const ctx = this.ctx;
    const target = this.layers.beds?.input ?? this.beds;
    if (!ctx || !target) return;
    const src = ctx.createBufferSource();
    src.buffer = voice.buffer;
    src.loop = true;
    src.playbackRate.value = voice.snippet.rate;
    const gain = ctx.createGain();
    gain.gain.value = Math.min(1, voice.snippet.level) * 0.4;
    src.connect(gain);
    gain.connect(target);
    src.start();
    voice.loopSrc = src;
  }

  private stopSnippetBeds() {
    this.snippets.forEach((voice) => {
      try {
        voice.loopSrc?.stop();
      } catch {
        /* already stopped */
      }
      delete voice.loopSrc;
    });
  }

  private fireSnippets(trigger: SoundSnippet["trigger"], at: number) {
    const ctx = this.ctx;
    const target = this.layers.accents?.input ?? this.accents;
    if (!ctx || !target) return;
    this.snippets
      .filter((v) => v.snippet.trigger === trigger && at >= v.next)
      .forEach((voice) => this.playSnippetVoice(voice, at, target, trigger));
  }

  /** Fire a specific Garage snippet from a profile IF/THEN rule. */
  fireSnippetById(snippetId: string) {
    const ctx = this.ctx;
    const target = this.layers.accents?.input ?? this.accents;
    if (!ctx || !target) return;
    const voice = this.snippets.find((v) => v.snippet.id === snippetId);
    if (!voice) return;
    const at = this.now();
    if (at < voice.next) return;
    this.playSnippetVoice(voice, at, target, voice.snippet.trigger);
  }

  private playSnippetVoice(
    voice: SnippetVoice,
    at: number,
    target: AudioNode,
    trigger: SoundSnippet["trigger"],
  ) {
    const ctx = this.ctx;
    if (!ctx) return;
    const cooldown =
      trigger === "cruise" ? (voice.snippet.everySeconds ?? 25) : voice.buffer.duration + 2.5;
    voice.next = at + cooldown;
    const src = ctx.createBufferSource();
    src.buffer = voice.buffer;
    src.playbackRate.value = voice.snippet.rate;
    const gain = ctx.createGain();
    gain.gain.value = Math.min(1.5, voice.snippet.level) * 0.6;
    src.connect(gain);
    gain.connect(target);
    src.start(at);
  }

  /** One-shot audition of a snippet outside a drive (used by the Studio list). */
  static async previewSnippet(dataUrl: string, rate = 1, level = 1) {
    const ctx = new AudioContext();
    try {
      const res = await fetch(dataUrl);
      const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = rate;
      const gain = ctx.createGain();
      gain.gain.value = Math.min(1, level) * 0.8;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start();
      await new Promise((r) => setTimeout(r, (buffer.duration / rate) * 1000 + 200));
    } finally {
      await ctx.close();
    }
  }

  /* --------------------------------------------------------------- buffers */

  private getNoise(ctx: BaseAudioContext, colour: "white" | "pink" = "white") {
    if (colour === "white") {
      if (!this.whiteBuffer) {
        const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i += 1) data[i] = audioRandom() * 2 - 1;
        this.whiteBuffer = buffer;
      }
      return this.whiteBuffer;
    }
    if (!this.pinkBuffer) {
      // Voss-McCartney style pink noise: much closer to water, wind and gravel.
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0,
        b1 = 0,
        b2 = 0,
        b3 = 0,
        b4 = 0,
        b5 = 0,
        b6 = 0;
      for (let i = 0; i < data.length; i += 1) {
        const w = audioRandom() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.016898;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      }
      this.pinkBuffer = buffer;
    }
    return this.pinkBuffer;
  }

  /** Diagnostics/tests: siren overlay state for aliased profiles. */
  sirenDiagnostics(): {
    active: boolean;
    gain: number;
    connected: boolean;
    mode: "wail" | "yelp" | null;
  } {
    const d = this.siren?.diagnostics?.();
    return {
      active: !!this.siren,
      gain: d?.gain ?? 0,
      connected: d?.connected ?? false,
      mode: this.siren?.mode() ?? null,
    };
  }

  /** Diagnostics/tests: Santa Christmas Sleigh runners (null for other sounds). */
  sleighRunnerDiagnostics(): ReturnType<SleighRunner["diagnostics"]> | null {
    return this.sleighRunner?.diagnostics() ?? null;
  }

  /** Diagnostics/tests: Santa V8 Sleigh recorded Christmas bells (null for other sounds). */
  christmasBellsDiagnostics(): ReturnType<ChristmasBellsOverlay["diagnostics"]> | null {
    return this.christmasBells?.diagnostics() ?? null;
  }

  /** Diagnostics/tests: Santa Christmas Sleigh jingles (null for other sounds). */
  sleighJinglesDiagnostics(): ReturnType<SleighJingles["diagnostics"]> | null {
    return this.sleighJingles?.diagnostics() ?? null;
  }

  sleighSongDiagnostics(): ReturnType<SleighSong["diagnostics"]> | null {
    return this.sleighSong?.diagnostics() ?? null;
  }

  /** Diagnostics/tests: Santa V8 Sleigh bells (null for other sounds). */
  sleighBellsDiagnostics(): ReturnType<SleighBellsOverlay["diagnostics"]> | null {
    return this.sleighBells?.diagnostics() ?? null;
  }

  /** Diagnostics/tests: Private Jet Oberpfaffenhofen airfield frame (null for other sounds). */
  jetAirfieldDiagnostics(): ReturnType<JetAirfield["diagnostics"]> | null {
    return this.jetAirfield?.diagnostics() ?? null;
  }

  /* -------------------------------------------------------- profile switch */

  /**
   * Switching profiles never jumps in loudness: fade the current body out,
   * build the new voices silently, then fade in (sequential - avoids correlated
   * dual-source gain spikes). Total crossfade stays in the 300–600 ms band.
   * Latest selection wins; failed builds leave the previous sound usable.
   */
  setProfile(requested: SoundProfile, force = false) {
    // Internal rebuilds (always forced) may pass the resolved base back in - keep the alias
    // then. A user's pick is never remapped: Private Jet -> Ge-Squared O))) or Police Patrol ->
    // American Muscle V8 mid-drive must switch to the picked sound.
    if (
      force &&
      this.requestedProfile &&
      SOUND_ALIASES[this.requestedProfile.id]?.base === requested.id
    ) {
      requested = this.requestedProfile;
    }
    this.requestedProfile = requested;
    const alias = SOUND_ALIASES[requested.id];
    const profile = alias ? getProfile(alias.base) : requested;
    const overlayChanged = (alias?.overlay ?? null) !== this.overlayKind;
    this.overlayKind = alias?.overlay ?? null;
    const ctx = this.ctx;
    const body = this.body;
    if (!ctx || !this.filter) {
      this.profile = profile;
      return;
    }
    if (!force && !overlayChanged && this.profile?.id === profile.id && this.voices.length) return;
    const generation = ++this.swapGeneration;
    if (force || !this.voices.length || !body) {
      if (this.swapTimer) clearTimeout(this.swapTimer);
      this.swapTimer = null;
      this.swapping = false;
      this.applyProfileBuild(profile, null);
      return;
    }
    if (this.swapTimer) clearTimeout(this.swapTimer);
    this.swapping = true;
    const previous = this.profile;
    // Sequential linear fades (~220 ms out + ~320 ms in ≈ 540 ms). No dual-voice overlap.
    const fadeOut = 0.22;
    const fadeIn = 0.32;
    try {
      body.gain.cancelScheduledValues(ctx.currentTime);
      body.gain.setValueAtTime(body.gain.value, ctx.currentTime);
      body.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + fadeOut);
    } catch {
      /* closed / interrupted context */
    }
    this.swapTimer = setTimeout(
      () => {
        this.swapTimer = null;
        if (generation !== this.swapGeneration) {
          this.swapping = false;
          return;
        }
        const c = this.ctx;
        if (!c || !this.body) {
          this.swapping = false;
          return;
        }
        const ok = this.applyProfileBuild(profile, previous);
        if (!ok) {
          this.swapping = false;
          try {
            this.body.gain.cancelScheduledValues(c.currentTime);
            this.body.gain.setValueAtTime(0.0001, c.currentTime);
            this.body.gain.linearRampToValueAtTime(1, c.currentTime + fadeIn);
          } catch {
            /* closed / interrupted context */
          }
          return;
        }
        if (generation !== this.swapGeneration) {
          this.swapping = false;
          return;
        }
        try {
          this.body.gain.setValueAtTime(0.0001, c.currentTime);
          this.body.gain.linearRampToValueAtTime(1, c.currentTime + fadeIn);
        } catch {
          /* closed / interrupted context */
        }
        this.swapping = false;
      },
      fadeOut * 1000 + 30,
    );
  }

  /** @returns false when build failed and the previous profile was restored. */
  private applyProfileBuild(profile: SoundProfile, previous: SoundProfile | null): boolean {
    try {
      this.buildProfile(profile);
      return true;
    } catch (error) {
      reportAudioError(error);
      this.teardownVoices();
      this.improved = null;
      this.hybrid = null;
      this.disposeEngineLayers();
      if (previous && previous.id !== profile.id) {
        try {
          this.buildProfile(previous);
          return false;
        } catch (restoreError) {
          reportAudioError(restoreError);
        }
      }
      this.profile = profile;
      return false;
    }
  }

  private buildProfile(profile: SoundProfile) {
    const ctx = this.ctx;
    const filter = this.filter;
    if (!ctx || !filter) {
      this.profile = profile;
      return;
    }
    this.teardownVoices();
    this.hybridLoadController?.abort();
    this.hybridLoadController = null;
    this.profile = profile;
    // Bright Retro Arcade transients can overshoot the oversampled soft ceiling.
    // A profile-specific -0.5 dB post-shaper trim restores sample headroom while
    // keeping the original mix and returning all other profiles to unity gain.
    this.peakProtect?.headroom.gain.setValueAtTime(
      profile.id === "retro-arcade" ? 10 ** (-0.5 / 20) : 1,
      this.now(),
    );
    if (profile.id === ERA_JOURNEY_ID && this.cabinIn) {
      const output = this.cabinIn;
      this.eraJourney = new EraJourneySynth(ctx, output, (source, destination, era) => {
        const voice = new SoundEngine();
        voice.setRealismEngine(this.realismEngine);
        voice.setAdvancedTransientsEnabled(this.advancedTransientsEnabled);
        voice.startRoutedVoice(ctx, source, destination, this.experienceSeed + era * 107);
        // Sample-backed combustion can take a moment to initialise. Other sources are immediate.
        const ready =
          source.id === "american-muscle-v8" || source.id === "racing-v10" || source.id === "traby"
            ? voice.whenSamplesReady()
            : undefined;
        return {
          update(state, time) {
            voice.setRenderTime(time);
            voice.update(state);
          },
          dispose() {
            voice.disposeRoutedVoice();
          },
          ...(ready ? { ready } : {}),
        };
      });
      return;
    }
    this.buildRecordedBed(profile);

    const busesOk = Boolean(this.body && this.accents && this.beds);
    const strategyBuses = busesOk
      ? {
          body: this.body!,
          accents: this.accents!,
          beds: this.beds!,
          profile: this.profileBus?.input ?? this.body!,
        }
      : null;

    // Scale the primary engine into the mix when this requested profile has layers.
    // Aliases (Police Patrol) key off requestedProfile.id and are left unlayered.
    const layerStack =
      this.engineLayersEnabled && strategyBuses
        ? engineLayerStackFor(this.requestedProfile?.id ?? profile.id)
        : null;
    let engineBuses: StrategyBuses | null = strategyBuses;
    if (layerStack && strategyBuses) {
      const scaled = scaleStrategyBuses(
        ctx,
        strategyBuses,
        effectiveLayerGain(layerStack, layerStack.primaryGain),
      );
      this.layerGainNodes.push(...scaled.nodes);
      engineBuses = scaled.buses;
    }

    // Private Jet Oberpfaffenhofen: Ge-Squared runs on gated buses; parked = jet wind bed.
    if (this.overlayKind === "jet-airfield" && engineBuses && this.accents) {
      const airfield = airfieldFor(this.requestedProfile ?? profile);
      this.jetAirfield = createJetAirfield(
        ctx,
        engineBuses,
        airfield.bed,
        this.cabinIn ?? this.accents,
        { experienceTuning: this.experienceTuningEnabled, config: airfield.config },
      );
      engineBuses = this.jetAirfield.engineBuses;
    }

    // Overlay on an aliased sound (Police Patrol siren over the V8).
    if (this.overlayKind === "siren" && this.accents) {
      // Straight into the cabin bus (stable level, not tied to throttle or the user accents mix).
      this.siren = createSirenOverlay(ctx, this.cabinIn ?? this.accents);
    }
    // Santa V8 Sleigh: rolling clusters follow speed; isolated shakes answer movement.
    // The separate Santa Christmas Sleigh keeps its own overlay (below).
    if (this.overlayKind === "sleigh-bells" && this.accents) {
      const xmas = createChristmasBellsOverlay(ctx, this.cabinIn ?? this.accents, {
        seed: (this.experienceSeed ^ 0xc4a157e1) >>> 0,
      });
      this.christmasBells = xmas;
      xmas.load().catch((error) => console.warn("[elcamoso] christmas bells unavailable", error));
    }
    // Santa Christmas Sleigh (own profile, not an alias): real sleigh-bell jingles at random,
    // George's song as a quiet overlay (like the Caravan song overlay) and runners on snow.
    if (profile.id === SANTA_CHRISTMAS_SLEIGH_ID && this.accents) {
      const dest = this.cabinIn ?? this.accents;
      const jingles = new SleighJingles(ctx, dest);
      this.sleighJingles = jingles;
      jingles.load().catch((error) => console.warn("[elcamoso] sleigh jingles unavailable", error));
      const song = new SleighSong(ctx, dest);
      this.sleighSong = song;
      song.load().catch((error) => console.warn("[elcamoso] sleigh song unavailable", error));
      this.sleighRunner = createSleighRunner(ctx, dest);
    }

    // Background music bed under the profile's own sound (e.g. Dracula Carriage).
    const bgLevel = BACKGROUND_MUSIC_LEVELS[profile.id];
    if (bgLevel !== undefined && strategyBuses) {
      this.backgroundMusic = new AdaptiveMusicSynth();
      this.musicBoosted = false;
      if (this.backgroundMusic.build(ctx, profile, strategyBuses, this.experienceSeed)) {
        this.backgroundMusic.setLevel(bgLevel);
      } else {
        this.backgroundMusic.dispose();
        this.backgroundMusic = null;
      }
    }

    // Atmosphere layers that must survive strategy early-returns below.
    if (ALWAYS_LAYERED_PROFILE_IDS.has(profile.id)) this.buildAtmosphere(profile, ctx.currentTime);

    // Fusion - Engine + Symphony through FusionMixer.
    if (isFusionProfileId(profile.id) && strategyBuses) {
      this.fusion = new FusionSynth();
      const ok = this.fusion.build(ctx, profile, strategyBuses, this.experienceSeed);
      if (ok) return;
      this.fusion.dispose();
      this.fusion = null;
    }

    // Viral Mix plays the owner-licensed recording through SymphonySynth.
    // Do not fall through to AdaptiveMusicSynth — that path is the rejected soft procedural mix.
    // buildProfile is synchronous, so the pack is loaded then attached via whenSamplesReady.
    if (profile.id === "symphony-viral-mix" && strategyBuses) {
      const load = loadSymphonyPackBuffers(ctx, profile.id);
      this.samplesReady = load
        .then((loaded) => {
          if (this.profile?.id !== "symphony-viral-mix") return;
          if (loaded.degraded || loaded.buffers.size === 0) return;
          this.symphony?.dispose();
          this.symphony = new SymphonySynth();
          const ok = this.symphony.build(ctx, profile, strategyBuses, this.experienceSeed);
          if (!ok) {
            this.symphony.dispose();
            this.symphony = null;
          }
        })
        .catch((error) => {
          reportAudioError(error);
        });
      return;
    }

    // Drive the Music - adaptive arrangement: tempo, layers, accents and key follow the drive.
    if (
      (isSymphonyProfileId(profile.id) || ADAPTIVE_MUSIC_PROFILE_IDS.has(profile.id)) &&
      strategyBuses
    ) {
      this.symphony = new AdaptiveMusicSynth();
      const ok = this.symphony.build(ctx, profile, strategyBuses, this.experienceSeed);
      if (ok) return;
      this.symphony.dispose();
      this.symphony = null;
    }

    // Retro Arcade - speed-responsive procedural music (approved design).
    if (isRetroArcadeProfileId(profile.id) && strategyBuses) {
      this.retroArcade = new RetroArcadeSynth();
      const ok = this.retroArcade.build(ctx, profile, strategyBuses, this.experienceSeed);
      if (ok) return;
      this.retroArcade.dispose();
      this.retroArcade = null;
    }

    // Worlds - reactive sonic fiction from Drive Energy.
    if (isWorldProfileId(profile.id) && strategyBuses) {
      this.world = new WorldSynth();
      const ok = this.world.build(ctx, profile, strategyBuses, this.experienceSeed);
      if (ok) return;
      this.world.dispose();
      this.world = null;
    }

    // American Muscle V8 (Coyote v2, Nov 2026): one pre-rendered loop bank replaces the
    // live V8 + Big Twin engines that overloaded the Tesla browser. Police Patrol reuses it.
    // Ge-Squared O))) / '90 (Nov 2026): the same Coyote with their own voicing; Private Jet
    // (alias of Ge-Squared) keeps the previous Ge-Squared engine (coyoteVoicingFor).
    const coyoteVoicing = coyoteVoicingFor(profile.id, this.requestedProfile?.id);
    if (coyoteVoicing && strategyBuses) {
      // Startup is a once-per-drive event (spec: never replay the flare when the car stops
      // or the graph is rebuilt for a settings change); a new start() makes a new context.
      // Mark the context only once the flare really plays: drive start often builds the
      // profile twice, and the first synth is disposed before its bank has decoded.
      const startup =
        !this.routedVoice &&
        !(globalThis as { __ELC_COYOTE_NO_STARTUP?: boolean }).__ELC_COYOTE_NO_STARTUP &&
        this.coyoteStartupCtx !== ctx;
      const requestedId = this.requestedProfile?.id ?? profile.id;
      const coyote = new CoyoteV8Synth({
        startup,
        cruiseIdle: requestedId === "american-muscle-v8" || requestedId === "santa-sleigh",
        onStartup: () => {
          this.coyoteStartupCtx = ctx;
        },
        voicing: coyoteVoicing,
        redlineRpm: getDrivetrainPersonality(resolvePersonalityId(profile)).engine.redlineRpm,
      });
      coyote.build(ctx, strategyBuses);
      coyote.setShiftIntensity(this.shiftIntensity / 0.72);
      coyote.setAdvancedTransientsEnabled(this.advancedTransientsEnabled);
      this.coyote = coyote;
      this.samplesReady = coyote.ready;
      return;
    }

    // Snowmobile (Dec 2026): one pre-rendered CVT loop bank (rpm x load loops, track / snow
    // beds, clutch grab and crackle one-shots) replaces the live layered synthesis. If the bank
    // cannot load, the previous live strategy takes over (onFallback).
    if (
      isSnowmobileLoopProfileId(profile.id) &&
      this.synthesisMode === "improved" &&
      strategyBuses &&
      engineBuses
    ) {
      const fallbackBuses = engineBuses;
      const snowmobile: SnowmobileLoopSynth = new SnowmobileLoopSynth({
        onFallback: () => {
          if (this.snowmobile !== snowmobile || this.improved || !this.ctx) return;
          const improved = new ImprovedSynth();
          improved.setExperienceEnabled(this.experienceTuningEnabled);
          if (improved.build(this.ctx, profile, fallbackBuses)) {
            this.improved = improved;
            this.attachSecondaryEngineLayers(this.ctx, strategyBuses, new AbortController());
          } else {
            improved.dispose();
          }
        },
      });
      snowmobile.build(ctx, strategyBuses);
      snowmobile.setAdvancedTransientsEnabled(this.advancedTransientsEnabled);
      this.snowmobile = snowmobile;
      this.samplesReady = snowmobile.ready;
      return;
    }

    // Prompt 04: raw mechanical combustion (opt-in flag + realismEngine "v3" + pilot IDs).
    // Current / V2 paths below stay unchanged when the flag is off or mode is not v3.
    if (
      isDriveAudioV3Enabled() &&
      this.realismEngine === "v3" &&
      this.synthesisMode === "improved" &&
      isRawMechanicalPilotId(profile.id) &&
      isCombustionRealismV2Profile(profile.id) &&
      engineBuses
    ) {
      this.hybrid = new HybridCombustionSynth();
      const quality = resolveRawMechanicalQualityTier(ctx);
      const ok = this.hybrid.build(ctx, profile, engineBuses, {
        rawMechanical: rawMechanicalPresetFor(profile.id, quality),
        perf: hybridPerfOptionsFor(profile.id, ctx),
      });
      if (ok) {
        this.hybrid.setAdvancedTransientsEnabled(this.advancedTransientsEnabled);
        this.hybrid.setShiftIntensity(this.shiftIntensity);
        this.hybrid.setCharacterFeel(this.bodyCharacter, this.mechanicalCharacter);
        {
          const controller = new AbortController();
          this.hybridLoadController = controller;
          void this.prepareHybridSampleLayer(this.hybrid, ctx, profile, controller);
          this.attachSecondaryEngineLayers(ctx, strategyBuses!, controller);
        }
        return;
      }
      this.hybrid.dispose();
      this.hybrid = null;
      // Fall through to V2 if raw build fails.
    }

    // Realism V2 hybrid combustion - A/B vs current Improved / Dynamic Drive path.
    // Also the safe fallback when V3 is requested but the flag is off / pilot missing.
    if (
      (this.realismEngine === "v2" || this.realismEngine === "v3") &&
      this.synthesisMode === "improved" &&
      isCombustionRealismV2Profile(profile.id) &&
      engineBuses
    ) {
      this.hybrid = new HybridCombustionSynth();
      const ok = this.hybrid.build(ctx, profile, engineBuses, {
        perf: hybridPerfOptionsFor(profile.id, ctx),
      });
      if (ok) {
        this.hybrid.setAdvancedTransientsEnabled(this.advancedTransientsEnabled);
        this.hybrid.setShiftIntensity(this.shiftIntensity);
        this.hybrid.setCharacterFeel(this.bodyCharacter, this.mechanicalCharacter);
        {
          const controller = new AbortController();
          this.hybridLoadController = controller;
          void this.prepareHybridSampleLayer(this.hybrid, ctx, profile, controller);
          this.attachSecondaryEngineLayers(ctx, strategyBuses!, controller);
        }
        return;
      }
      this.hybrid.dispose();
      this.hybrid = null;
    }

    const useDynamicDrive =
      this.dynamicDriveEnabled &&
      this.synthesisMode === "improved" &&
      this.realismEngine === "current" &&
      supportsDynamicDrive(profile);

    if (useDynamicDrive && engineBuses) {
      this.dynamicDrive = new DynamicDriveSynth();
      const ok = this.dynamicDrive.build(ctx, profile, engineBuses);
      if (ok) return;
      this.dynamicDrive?.dispose();
      this.dynamicDrive = null;
    }

    if (this.synthesisMode === "improved" && engineBuses) {
      this.improved = new ImprovedSynth();
      this.improved.setExperienceEnabled(this.experienceTuningEnabled);
      const ok = this.improved.build(ctx, profile, engineBuses);
      if (ok) {
        this.attachSecondaryEngineLayers(ctx, strategyBuses!, new AbortController());
        return;
      }
      // Fall through to original if no strategy registered.
      this.improved?.dispose();
      this.improved = null;
    }

    profile.voice.harmonics.forEach((ratio, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const core = profile.voice.coreLevel ?? 1;
      osc.type = i === 0 ? profile.voice.wave : i < 2 ? profile.voice.wave : "sawtooth";
      osc.detune.value = (i % 2 === 0 ? 1 : -1) * profile.voice.detune * (i + 1);
      osc.frequency.value = profile.voice.baseFrequency * ratio;
      gain.gain.value = (0.34 / (i + 1.4)) * core;
      osc.connect(gain);
      gain.connect(filter);
      osc.start();
      this.voices.push({ osc, gain, ratio });
    });

    if (profile.voice.noise > 0) {
      const src = ctx.createBufferSource();
      src.buffer = this.getNoise(ctx, profile.voice.noiseColor ?? "white");
      src.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(gain);
      gain.connect(filter);
      src.start();
      this.noise = { src, gain };
    }

    const { lfoRate, lfoDepth, lfoTarget } = profile.voice;
    if (lfoRate && lfoDepth && lfoTarget) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = lfoRate;
      gain.gain.value = lfoDepth;
      osc.connect(gain);
      if (lfoTarget === "pitch") {
        this.voices.forEach(({ osc: v }) => gain.connect(v.detune));
      } else if (lfoTarget === "filter") {
        gain.connect(filter.frequency);
      } else if (this.body) {
        gain.gain.value = Math.min(0.5, lfoDepth / 100);
        gain.connect(this.body.gain);
      }
      osc.start();
      this.lfo = { osc, gain };
    }

    if (!ALWAYS_LAYERED_PROFILE_IDS.has(profile.id))
      (profile.voice.textures ?? []).forEach((spec) => this.buildTexture(spec));

    const now = ctx.currentTime;
    this.rhythms = [profile.voice.rhythm, profile.voice.rhythmB]
      .filter((r): r is RhythmSpec => Boolean(r))
      .map((spec) => ({ spec, next: now + 0.2, step: 0 }));
    if (!ALWAYS_LAYERED_PROFILE_IDS.has(profile.id)) {
      this.signals = (profile.voice.signals ?? []).map((spec) => ({
        spec,
        // stagger the first event so nothing fires the instant a drive starts
        next: now + 4 + audioRandom() * spec.everySeconds,
      }));
    }
  }

  private buildAtmosphere(profile: SoundProfile, now: number) {
    (profile.voice.textures ?? []).forEach((spec) => this.buildTexture(spec));
    this.signals = (profile.voice.signals ?? []).map((spec) => ({
      spec,
      next: now + 4 + audioRandom() * Math.min(12, spec.everySeconds),
    }));
  }

  /** Diagnostics/tests: atmosphere layers (textures + scheduled events + music). */
  atmosphereDiagnostics() {
    return {
      textures: this.textures.map((x) => ({ kind: x.spec.kind, gain: x.gain.gain.value })),
      signals: this.signals.map((c) => ({
        kind: c.spec.kind,
        next: c.next,
        everySeconds: c.spec.everySeconds,
        jitter: c.spec.jitter ?? 0,
      })),
      music: !!this.backgroundMusic,
    };
  }

  /** Continuous atmospheric bed: water wash, wind, gravel, steam, crowd, rumble. */
  private buildTexture(spec: TextureSpec) {
    const ctx = this.ctx;
    const beds = this.beds;
    if (!ctx || !beds) return;

    const src = ctx.createBufferSource();
    src.buffer = this.getNoise(ctx, spec.kind === "sizzle" ? "white" : "pink");
    src.loop = true;
    src.playbackRate.value = spec.kind === "gravel" ? 1.35 : 1;

    const filter = ctx.createBiquadFilter();
    if (spec.kind === "rumble") {
      filter.type = "lowpass";
      filter.Q.value = 0.8;
    } else if (spec.kind === "water" || spec.kind === "crowd") {
      filter.type = "bandpass";
      filter.Q.value = spec.kind === "water" ? 0.6 : 1.1;
    } else if (spec.kind === "sizzle" || spec.kind === "steam") {
      filter.type = "highpass";
      filter.Q.value = 0.7;
    } else {
      filter.type = "bandpass";
      filter.Q.value = 0.9;
    }
    filter.frequency.value = spec.tone;

    const gain = ctx.createGain();
    gain.gain.value = 0.0001;

    // Each bed gets its own placement, so water, gravel and wind occupy
    // different points in the field instead of stacking in the centre.
    const panner = ctx.createStereoPanner();
    const phase = this.textures.length * 1.7;

    const extra: AudioScheduledSourceNode[] = [];
    if (spec.kind === "siren") {
      // Quiet two-tone wail: a triangle tone swept slowly by a sine LFO (no noise).
      filter.type = "lowpass";
      filter.Q.value = 0.5;
      filter.frequency.value = spec.tone * 3;
      const tone = ctx.createOscillator();
      tone.type = "triangle";
      tone.frequency.value = spec.tone;
      const sweep = ctx.createOscillator();
      sweep.type = "sine";
      sweep.frequency.value = 0.17;
      const sweepDepth = ctx.createGain();
      sweepDepth.gain.value = spec.tone * 0.36;
      sweep.connect(sweepDepth);
      sweepDepth.connect(tone.frequency);
      tone.connect(filter);
      tone.start();
      sweep.start();
      extra.push(tone, sweep);
    } else {
      src.connect(filter);
    }
    filter.connect(gain);
    gain.connect(panner);
    panner.connect(beds);
    src.start();

    const node: TextureNode = { spec, gain, filter, src, panner, phase, extra };

    // Slow surge so water and wind breathe instead of sitting flat.
    if (spec.surge) {
      const osc = ctx.createOscillator();
      const depth = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = spec.surge;
      depth.gain.value = spec.level * 0.45;
      osc.connect(depth);
      depth.connect(gain.gain);
      osc.start();
      node.lfo = { osc, gain: depth };
    }

    this.textures.push(node);
  }

  /** UI master volume 0..1. Zero is silence. Perceptual curve applied internally. */
  setVolume(value: number) {
    this.volume = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
    this.applyUserStageGain(0.2);
    this.applyRoadCabin(this.lastRoadSpeedMs);
  }

  /** Additive, off-able road-loudness / calm-cabin prefs. Does not change profile character. */
  setRoadCabinPrefs(prefs: {
    matchVolumeToSpeed: boolean;
    intensity: RoadLoudnessIntensity;
    calmCabin: boolean;
  }) {
    this.matchVolumeToSpeed = prefs.matchVolumeToSpeed === true;
    this.matchVolumeToSpeedIntensity = sanitizeRoadLoudnessIntensity(prefs.intensity);
    this.calmCabin = prefs.calmCabin === true;
    this.applyRoadCabin(this.lastRoadSpeedMs);
  }

  private applyRoadCabin(speedMs: number) {
    this.lastRoadSpeedMs = Number.isFinite(speedMs) ? Math.max(0, speedMs) : 0;
    const ctx = this.ctx;
    if (!ctx) return;
    const t = this.now();
    const dt =
      this.roadCabinLastTime > 0
        ? Math.min(0.25, Math.max(0.001, t - this.roadCabinLastTime))
        : 1 / 60;
    this.roadCabinLastTime = t;
    const rawKmh = this.lastRoadSpeedMs * 3.6;
    this.smoothedRoadKmh = smoothRoadSpeedKmh(this.smoothedRoadKmh, rawKmh, dt);
    const loud = roadLoudnessTargets({
      enabled: this.matchVolumeToSpeed,
      intensity: this.matchVolumeToSpeedIntensity,
      speedKmh: this.smoothedRoadKmh,
      userVolume: this.volume,
    });
    if (this.roadLoudnessGain) {
      this.roadLoudnessGain.gain.setTargetAtTime(
        Math.max(0.0001, loud.gainLinear),
        t,
        ROAD_LOUDNESS_TAU_SECONDS,
      );
    }
    if (this.roadLoudnessBass) {
      this.roadLoudnessBass.gain.setTargetAtTime(loud.bassDb, t, ROAD_LOUDNESS_TAU_SECONDS);
    }
    const cabinLevel = calmCabinGainLinear({
      enabled: this.calmCabin,
      speedKmh: this.smoothedRoadKmh,
      userVolume: this.volume,
    });
    if (this.calmCabin && cabinLevel > 0 && this.cabinIn) {
      if (!this.calmCabinBed) {
        this.calmCabinBed = createCalmCabinBed(ctx, this.cabinIn);
        this.calmCabinBed.start();
      }
      this.calmCabinBed.setLevel(cabinLevel, t);
    } else if (this.calmCabinBed) {
      this.calmCabinBed.setLevel(0, t, 0.08);
    }
  }

  /** Read-only playback clock; does not inspect, record or modify audio. */
  getPlaybackClockMs(profileId: string): number | null {
    if (
      !this.ctx ||
      this.ctx.state !== "running" ||
      this.intentionalSuspend ||
      this.volume <= 0 ||
      this.swapping ||
      this.requestedProfile?.id !== profileId
    )
      return null;
    return this.ctx.currentTime * 1000;
  }

  getVolume() {
    return this.volume;
  }

  /* ---------------------------------------------------------------- meter */

  /**
   * Live loudness reading. `headroom` is how much room is left before the
   * output ceiling (1 = silent, 0 = at the ceiling) and `reduction` shows how
   * hard the safety limiter is working.
   */
  getMeter(): MeterReading | null {
    const analyser = this.analyser;
    const buf = this.meterBuffer;
    const preAnalyser = this.preAnalyser;
    const preBuf = this.preMeterBuffer;
    if (!analyser || !buf || !preAnalyser || !preBuf) return null;
    try {
      analyser.getFloatTimeDomainData(buf);
      preAnalyser.getFloatTimeDomainData(preBuf);
    } catch {
      return null;
    }
    let peak = 0;
    let sum = 0;
    let overloadSampleCount = 0;
    for (let i = 0; i < buf.length; i += 1) {
      const v = buf[i] ?? 0;
      const a = Math.abs(v);
      if (a > peak) peak = a;
      if (a >= SAMPLE_PEAK_CEILING_LINEAR) overloadSampleCount += 1;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / buf.length);
    let prePeak = 0;
    let preSum = 0;
    for (let i = 0; i < preBuf.length; i += 1) {
      const v = preBuf[i] ?? 0;
      prePeak = Math.max(prePeak, Math.abs(v));
      preSum += v * v;
    }
    const ceiling = SAMPLE_PEAK_CEILING_LINEAR;
    const samplePeakDbfs = linearToDb(peak);
    return {
      prePeak: Math.min(1, prePeak),
      preRms: Math.min(1, Math.sqrt(preSum / preBuf.length)),
      peak: Math.min(1, peak),
      rms: Math.min(1, rms),
      headroom: Math.max(0, 1 - Math.min(1, peak / ceiling)),
      reduction: this.profileBus?.getCompressorReductionDb() ?? 0,
      compressorReduction: this.profileBus?.getCompressorReductionDb() ?? 0,
      samplePeakDbfs,
      nearCeiling: samplePeakDbfs >= SAMPLE_PEAK_CEILING_DBFS - 0.5,
      overloadSampleCount,
    };
  }

  getPerf(): { baseLatencyMs: number; outputLatencyMs: number; currentTime: number } {
    const ctx = this.live();
    if (!ctx) return { baseLatencyMs: 0, outputLatencyMs: 0, currentTime: 0 };
    return {
      baseLatencyMs: (ctx.baseLatency ?? 0) * 1000,
      outputLatencyMs: (ctx.outputLatency ?? 0) * 1000,
      currentTime: ctx.currentTime,
    };
  }

  private disposeEngineLayers() {
    for (const synth of this.hybridLayers) {
      try {
        synth.dispose();
      } catch {
        /* already disposed */
      }
    }
    this.hybridLayers = [];
    disposeGainNodes(this.layerGainNodes);
    this.layerGainNodes = [];
  }

  /**
   * Run additional catalog engines in parallel under the requested profile,
   * driven by the same RPM / throttle / speed as the primary.
   */
  private attachSecondaryEngineLayers(
    ctx: BaseAudioContext,
    buses: {
      body: AudioNode;
      accents: AudioNode;
      beds: AudioNode;
      profile: AudioNode;
    },
    controller: AbortController,
  ) {
    const requestedId = this.requestedProfile?.id ?? this.profile?.id ?? "";
    const stack = this.engineLayersEnabled ? engineLayerStackFor(requestedId) : null;
    if (!stack) return;
    const loads: Promise<void>[] = [];
    for (const spec of stack.layers) {
      if (spec.profileId === requestedId) continue;
      const layerProfile = getProfile(spec.profileId);
      if (!layerProfile || !isCombustionRealismV2Profile(layerProfile.id)) continue;
      const scaled = scaleStrategyBuses(ctx, buses, effectiveLayerGain(stack, spec.gain));
      this.layerGainNodes.push(...scaled.nodes);
      const synth = new HybridCombustionSynth();
      const ok = synth.build(ctx, layerProfile, scaled.buses, {
        continuousOnly: spec.continuousOnly === true,
        perf: hybridPerfOptionsFor(this.profile?.id ?? requestedId, ctx, "layer"),
      });
      if (!ok) {
        synth.dispose();
        continue;
      }
      synth.setCharacterFeel(this.bodyCharacter, this.mechanicalCharacter);
      this.hybridLayers.push(synth);
      loads.push(this.prepareHybridSampleLayer(synth, ctx, layerProfile, controller));
    }
    if (loads.length) {
      const previous = this.samplesReady;
      this.samplesReady = Promise.all([previous, ...loads]).then(() => undefined);
    }
  }

  /**
   * Prompt 05 hybrid sample layer: fetch/decode only for the active personality.
   * Stays outside AudioWorklet.process. Empty catalog → procedural, no loudness jump.
   * Stale loads after profile change are ignored via AbortController + loader generation.
   */
  private async prepareHybridSampleLayer(
    synth: HybridCombustionSynth,
    ctx: BaseAudioContext,
    profile: SoundProfile,
    controller: AbortController,
  ) {
    const recorded = synth.getRecordedLoopBank();
    if (recorded) {
      const ready = loadRecordedLoopBuffers(ctx, recorded, controller.signal)
        .then((buffers) => {
          if (
            controller.signal.aborted ||
            (this.hybrid !== synth && !this.hybridLayers.includes(synth))
          )
            return;
          synth.setRecordedLoopBuffers(buffers);
        })
        .catch((error) => {
          if (
            controller.signal.aborted ||
            (this.hybrid !== synth && !this.hybridLayers.includes(synth))
          )
            return;
          reportAudioError(error);
        });
      this.samplesReady = ready;
      await ready;
      return;
    }
    const loader = getSharedSampleLoader();
    const generation = loader.invalidate();
    try {
      const personality = resolvePersonalityId(profile);
      const manifest = await fetchSoundAssetManifest({
        personality,
        signal: controller.signal,
      });
      if (
        controller.signal.aborted ||
        (this.hybrid !== synth && !this.hybridLayers.includes(synth))
      )
        return;
      const result = await loader.loadManifestAssets(ctx, manifest, {
        signal: controller.signal,
        generation,
      });
      if (
        controller.signal.aborted ||
        (this.hybrid !== synth && !this.hybridLayers.includes(synth)) ||
        result.stale
      )
        return;
      synth.setDecodedSamples(result.buffers);
    } catch (error) {
      if (
        controller.signal.aborted ||
        (this.hybrid !== synth && !this.hybridLayers.includes(synth))
      )
        return;
      synth.setDecodedSamples(new Map());
      reportAudioError(error);
    }
  }

  private samplesReady: Promise<void> = Promise.resolve();
  private bed: RecordedBed | null = null;
  private bedReady: Promise<void> = Promise.resolve();

  /** Resolves once the active profile's recorded loops are decoded (or failed). */
  whenSamplesReady(): Promise<void> {
    return Promise.all([this.samplesReady, this.bedReady]).then(() => undefined);
  }

  /** Recorded texture bed (non-hybrid profiles with a RECORDED_BEDS entry). */
  private buildRecordedBed(profile: SoundProfile) {
    // Stop the previous profile's bed and snorts (e.g. carriage hooves must not keep
    // playing, or keep ducking the engine, after switching to a motorcycle).
    this.disposeRecordedBed();
    if (isHorseSnortProfile(profile.id) && this.ctx && this.cabinIn) {
      const snorts = new HorseSnorts(this.ctx, this.cabinIn, profile.id);
      this.snorts = snorts;
      snorts.load().catch((error) => console.warn("[elcamoso] snorts unavailable", error));
      // No neighs for snort-only animals (Santa Christmas Sleigh reindeer).
      if (isHorseWhinnyProfile(profile.id)) {
        const whinnies = new HorseWhinnies(
          this.ctx,
          this.cabinIn,
          profile.id,
          snorts.scheduler ?? null,
        );
        this.whinnies = whinnies;
        whinnies.load().catch((error) => console.warn("[elcamoso] whinnies unavailable", error));
      }
    }
    if (isCaravanStreetCallProfile(profile.id) && this.ctx && this.cabinIn) {
      const calls = new CaravanStreetCalls(this.ctx, this.cabinIn);
      this.streetCalls = calls;
      calls.load().catch((error) => console.warn("[elcamoso] street calls unavailable", error));
    }
    const cfg = getRecordedBed(profile.id);
    const ctx = this.ctx;
    if (!cfg || !ctx || !this.cabinIn) return;
    const bed = new RecordedBed(ctx, cfg, this.cabinIn);
    this.bed = bed;
    this.bedReady = bed.load().catch((error) => {
      console.warn("[elcamoso] recorded bed unavailable", cfg.profileId, error);
    });
  }

  private snorts: HorseSnorts | null = null;
  private whinnies: HorseWhinnies | null = null;
  private streetCalls: CaravanStreetCalls | null = null;

  private disposeRecordedBed() {
    this.snorts?.dispose();
    this.snorts = null;
    this.whinnies?.dispose();
    this.whinnies = null;
    this.streetCalls?.dispose();
    this.streetCalls = null;
    this.bed?.dispose();
    this.bed = null;
    this.bedReady = Promise.resolve();
    if (this.layers && this.ctx) {
      const t = this.ctx.currentTime;
      for (const layer of Object.values(this.layers)) layer?.input.gain.setTargetAtTime(1, t, 0.05);
    }
  }

  private updateRecordedBed(state: DriveState, t: number) {
    const bed = this.bed;
    if (!bed || !this.layers) return;
    const presence = bed.update(state, t);
    const scale = Math.max(0.05, 1 - bed.cfg.duck * presence);
    for (const layer of Object.values(this.layers)) {
      layer?.input.gain.setTargetAtTime(scale, t, 0.2);
    }
  }

  /* ------------------------------------------------------------- per-frame */

  update(state: DriveState) {
    const ctx = this.ctx;
    const profile = this.profile;
    if (!ctx || !profile || !this.filter || this.swapping) return;
    this.resumeIfUnexpectedlySuspended();
    this.applyRoadCabin(state.speed);
    const t = this.now();
    if (this.eraJourney) {
      this.eraJourney.update(state, t);
      this.lastLoadScale = mildMasterLoadScale(state.load, state.regen);
      this.applyUserStageGain(0.12);
      return;
    }
    this.updateRecordedBed(state, t);
    if (this.snorts && isHorseSnortProfile(profile.id)) this.snorts.update(state, t);
    if (this.whinnies && isHorseSnortProfile(profile.id)) this.whinnies.update(state, t);
    if (this.streetCalls && isCaravanStreetCallProfile(profile.id))
      this.streetCalls.update(state, t);
    if (this.backgroundMusic) {
      this.backgroundMusic.update(state, t);
      const boost = BACKGROUND_MUSIC_SPEED_BOOST[profile.id];
      if (boost) {
        const kmh = Math.max(0, state.speed || 0) * 3.6;
        const on = this.musicBoosted ? kmh > boost.offKmh : kmh >= boost.onKmh;
        if (on !== this.musicBoosted) {
          this.musicBoosted = on;
          this.backgroundMusic.rampLevel(
            on ? boost.level : (BACKGROUND_MUSIC_LEVELS[profile.id] ?? 1),
            t,
            boost.tau,
          );
        }
      }
    }
    if (this.siren) this.siren.update(state, t);
    if (this.sleighBells) this.sleighBells.update(state, t);
    if (this.christmasBells) this.christmasBells.update(state, t);
    if (this.sleighJingles) this.sleighJingles.update(state, t);
    if (this.sleighSong) this.sleighSong.update(state, t);
    if (this.sleighRunner) this.sleighRunner.update(state, t);
    if (this.jetAirfield) this.jetAirfield.update(state, t);

    if (
      this.improved ||
      this.dynamicDrive ||
      this.hybrid ||
      this.coyote ||
      this.snowmobile ||
      this.symphony ||
      this.fusion ||
      this.world ||
      this.retroArcade
    ) {
      if (this.fusion) this.fusion.update(state, t);
      if (this.symphony) this.symphony.update(state, t);
      if (this.world) this.world.update(state, t);
      if (this.retroArcade) this.retroArcade.update(state, t);
      if (this.hybrid) this.hybrid.update(state, t);
      if (this.coyote) this.coyote.update(state, t);
      if (this.snowmobile) this.snowmobile.update(state, t);
      for (const layer of this.hybridLayers) layer.update(state, t);
      if (this.improved) this.improved.update(state, t);
      if (this.dynamicDrive) this.dynamicDrive.update(state, t);
      if (ALWAYS_LAYERED_PROFILE_IDS.has(profile.id)) {
        this.updateTextures(state, t);
        this.signals.forEach((clock) => this.scheduleSignal(clock, state));
      }
      this.updateSpace(state, t);
      if (state.throttle > 0.72 && this.lastThrottle <= 0.72) this.fireSnippets("throttle", t);
      if (state.regen > 0.5 && this.lastRegen <= 0.5) this.fireSnippets("regen", t);
      if (state.speed * 3.6 > 20 && state.throttle < 0.5) this.fireSnippets("cruise", t);
      this.lastThrottle = state.throttle;
      this.lastRegen = state.regen;
      if (this.master) {
        this.lastLoadScale = mildMasterLoadScale(state.load, state.regen);
        this.applyUserStageGain(0.12);
      }
      return;
    }

    const v = profile.voice;

    let fundamental: number;
    if (profile.drivetrainMode === "virtual-transmission") {
      fundamental = (state.rpm / 60) * (v.baseFrequency / 26);
    } else {
      fundamental = v.baseFrequency * (1 + state.load * 2.6 + state.throttle * 0.5);
    }
    fundamental = Math.max(18, Math.min(2800, fundamental));

    this.voices.forEach(({ osc, gain, ratio }, i) => {
      osc.frequency.setTargetAtTime(fundamental * ratio, t, 0.05);
      const brightness = 0.2 + state.load * 0.8;
      const core = v.coreLevel ?? 1;
      gain.gain.setTargetAtTime((0.3 / (i + 1.4)) * (i === 0 ? 1 : brightness) * core, t, 0.12);
    });

    const cutoff = v.filterBase + v.filterRange * Math.pow(state.load, 0.8);
    this.filter.frequency.setTargetAtTime(cutoff, t, 0.08);
    const q = v.filterQ ?? (profile.drivetrainMode === "continuous" ? 1.4 : 1.2);
    this.filter.Q.setTargetAtTime(q, t, 0.3);

    if (this.lfo && v.lfoRate) {
      this.lfo.osc.frequency.setTargetAtTime(v.lfoRate * (0.7 + state.load * 1.2), t, 0.2);
    }

    if (this.noise) {
      const texture = this.environment.textureScale ?? 1;
      const level = (v.noise * (0.18 + state.load * 0.55) + state.regen * v.noise * 0.35) * texture;
      this.noise.gain.gain.setTargetAtTime(level * 0.22, t, 0.15);
    }

    this.updateTextures(state, t);
    this.updateSpace(state, t);

    // Snippet triggers are edge-based so a held pedal cannot retrigger them.
    if (state.throttle > 0.72 && this.lastThrottle <= 0.72) this.fireSnippets("throttle", t);
    if (state.regen > 0.5 && this.lastRegen <= 0.5) this.fireSnippets("regen", t);
    if (state.speed * 3.6 > 20 && state.throttle < 0.5) this.fireSnippets("cruise", t);
    this.lastThrottle = state.throttle;
    this.lastRegen = state.regen;

    if (this.master) {
      this.lastLoadScale = mildMasterLoadScale(state.load, state.regen);
      this.applyUserStageGain(0.12);
    }

    this.rhythms.forEach((clock) => this.scheduleRhythm(clock, state));
    this.signals.forEach((clock) => this.scheduleSignal(clock, state));
  }

  private updateTextures(state: DriveState, t: number) {
    const kmh = state.speed * 3.6;
    const spread = this.environment.spread;
    const texture = this.environment.textureScale ?? 1;
    this.textures.forEach(({ spec, gain, filter, src, panner, phase }) => {
      const follow = spec.speedScale ?? 1;
      const motion = Math.min(1, kmh / 90);
      const amount = spec.level * (1 - follow + follow * (0.12 + motion * 0.95)) * texture;
      // regen adds hiss to water/wind: the sound of coasting
      const regenLift =
        texture > 0.01 && (spec.kind === "water" || spec.kind === "wind")
          ? state.regen * 0.2 * texture
          : 0;
      gain.gain.setTargetAtTime(Math.max(0.0001, amount + regenLift), t, 0.35);
      if (spec.kind === "siren") return;
      filter.frequency.setTargetAtTime(spec.tone * (0.8 + motion * 0.6), t, 0.4);
      // Beds drift wider and faster with speed: motion you can hear moving.
      const sway = Math.sin(t * (0.18 + motion * 0.5) + phase) * spread;
      panner.pan.setTargetAtTime(Math.max(-1, Math.min(1, sway)), t, 0.5);
      if (spec.kind === "gravel" || spec.kind === "water") {
        src.playbackRate.setTargetAtTime(0.85 + motion * 0.7, t, 0.5);
      }
    });
  }

  /* -------------------------------------------------------------- rhythms */

  /** Rhythmic events (hooves, wheels, bells, chuffs, splashes) that follow speed. */
  private scheduleRhythm(clock: RhythmClock, state: DriveState) {
    const ctx = this.ctx;
    if (!ctx || !this.accents) return;
    const spec = clock.spec;
    const horizon = ctx.currentTime + 0.3;
    if (clock.next < ctx.currentTime) clock.next = ctx.currentTime + 0.02;
    const rate = Math.max(0.25, spec.baseRate + spec.rateScale * state.load);
    const interval = 1 / rate;
    const level = spec.level * (0.35 + state.load * 0.85);

    while (clock.next < horizon) {
      this.fireAccent(spec.kind, clock.next, spec.tone, level, clock.step, state);
      clock.step += 1;
      const swing =
        spec.kind === "putt"
          ? clock.step % 2
            ? 0.62
            : 1.38
          : spec.kind === "clack" || spec.kind === "chug"
            ? clock.step % 2
              ? 0.74
              : 1.26
            : 1;
      clock.next += interval * swing;
    }
  }

  private fireAccent(
    kind: string,
    at: number,
    tone: number,
    level: number,
    step: number,
    state: DriveState,
  ) {
    switch (kind) {
      case "bell":
        return this.fireBell(at, tone, level, step);
      case "blat":
        return this.fireBlat(at, tone, level);
      case "gallop":
        return this.fireGallop(at, tone, level, state);
      case "splash":
        return this.fireSplash(at, tone, level, state);
      case "creak":
        return this.fireCreak(at, tone, level, step);
      case "laugh":
        return this.fireLaugh(at, tone, level, state);
      case "rotor":
        return this.fireRotor(at, tone, level, step, state);
      case "putt":
        return this.firePutt(at, tone, level, step);
      default:
        return this.fireBurst(kind, at, tone, level, step);
    }
  }

  /**
   * One main-rotor blade pass: low boom, mid whoosh with a Doppler fall, and a
   * brief tip hiss. Alternating pan keeps the chop moving around you.
   */
  private fireRotor(at: number, tone: number, level: number, step: number, state: DriveState) {
    const ctx = this.ctx;
    const out = this.bus();
    if (!ctx || !out) return;

    const pan = ctx.createStereoPanner();
    pan.pan.setValueAtTime(step % 2 === 0 ? -0.45 : 0.45, at);
    pan.pan.linearRampToValueAtTime(step % 2 === 0 ? 0.2 : -0.2, at + 0.12);
    pan.connect(out);

    const boom = Math.max(28, tone * (step % 2 ? 1.05 : 0.95));
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(boom, at);
    osc.frequency.exponentialRampToValueAtTime(Math.max(18, boom * 0.55), at + 0.14);
    og.gain.setValueAtTime(0.0001, at);
    og.gain.exponentialRampToValueAtTime(Math.max(0.0002, level * 0.95), at + 0.01);
    og.gain.exponentialRampToValueAtTime(0.0001, at + 0.18);
    osc.connect(og);
    og.connect(pan);
    osc.start(at);
    osc.stop(at + 0.22);

    // Blade slap: noise whoosh that falls in pitch as the blade passes.
    const whoosh = ctx.createBufferSource();
    whoosh.buffer = this.getNoise(ctx, "pink");
    whoosh.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 1.1;
    const whooshHz = 420 + state.load * 780;
    bp.frequency.setValueAtTime(whooshHz, at);
    bp.frequency.exponentialRampToValueAtTime(whooshHz * 0.35, at + 0.14);
    const wg = ctx.createGain();
    const slap = level * (0.55 + state.load * 0.7);
    wg.gain.setValueAtTime(0.0001, at);
    wg.gain.exponentialRampToValueAtTime(Math.max(0.0002, slap), at + 0.012);
    wg.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
    whoosh.connect(bp);
    bp.connect(wg);
    wg.connect(pan);
    whoosh.start(at);
    whoosh.stop(at + 0.2);

    // Tip vortex hiss
    const tip = ctx.createBufferSource();
    tip.buffer = this.getNoise(ctx, "white");
    tip.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(2800 + state.load * 2200, at);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.0001, at);
    tg.gain.exponentialRampToValueAtTime(Math.max(0.0002, level * 0.22), at + 0.008);
    tg.gain.exponentialRampToValueAtTime(0.0001, at + 0.09);
    tip.connect(hp);
    hp.connect(tg);
    tg.connect(pan);
    tip.start(at);
    tip.stop(at + 0.12);
  }

  /** A single-cylinder tractor stroke: putt ... putt ... with a lazy offbeat. */
  private firePutt(at: number, tone: number, level: number, step: number) {
    const ctx = this.ctx;
    const out = this.bus();
    if (!ctx || !out) return;
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(tone * (step % 2 ? 0.94 : 1.06), at);
    osc.frequency.exponentialRampToValueAtTime(tone * 0.55, at + 0.13);
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(tone * 7, at);
    lp.frequency.exponentialRampToValueAtTime(tone * 2.4, at + 0.14);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(out);
    osc.start(at);
    osc.stop(at + 0.24);

    // exhaust puff through the stack
    const src = ctx.createBufferSource();
    src.buffer = this.getNoise(ctx, "pink");
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 1.1;
    bp.frequency.value = tone * 5;
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, at);
    sg.gain.exponentialRampToValueAtTime(Math.max(0.0002, level * 0.45), at + 0.012);
    sg.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
    src.connect(bp);
    bp.connect(sg);
    sg.connect(out);
    src.start(at);
    src.stop(at + 0.2);
  }

  private bus() {
    return this.accents;
  }

  private fireBell(at: number, tone: number, level: number, step: number) {
    const ctx = this.ctx;
    const out = this.bus();
    if (!ctx || !out) return;
    // A sleigh bell is a small cluster of inharmonic partials, not one tone.
    const cluster = [1, 1.51, 2.13, 2.79];
    cluster.forEach((ratio, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(tone * ratio * (step % 3 === 0 ? 1.06 : 1), at);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, level / (i + 1.6)), at + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.26 + i * 0.05);
      osc.connect(gain);
      gain.connect(out);
      osc.start(at);
      osc.stop(at + 0.45);
    });
  }

  private fireBlat(at: number, tone: number, level: number) {
    const ctx = this.ctx;
    const out = this.bus();
    if (!ctx || !out) return;
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    lp.type = "lowpass";
    lp.frequency.value = 700;
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(tone * 1.4, at);
    osc.frequency.exponentialRampToValueAtTime(tone * 0.55, at + 0.34);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(level, at + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.4);
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(out);
    osc.start(at);
    osc.stop(at + 0.45);
  }

  /** One hoof: a wooden knock with a short body resonance and a dust tail. */
  private hoof(at: number, tone: number, level: number, hard: boolean) {
    const ctx = this.ctx;
    const out = this.bus();
    if (!ctx || !out) return;

    const src = ctx.createBufferSource();
    src.buffer = this.getNoise(ctx, "white");
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(tone * (hard ? 1.25 : 0.9), at);
    bp.frequency.exponentialRampToValueAtTime(tone * 0.55, at + 0.06);
    bp.Q.value = 5;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, level * (hard ? 1 : 0.7)), at + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.075);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(out);
    src.start(at);
    src.stop(at + 0.14);

    // wooden thump body
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(tone * 0.45, at);
    osc.frequency.exponentialRampToValueAtTime(tone * 0.28, at + 0.07);
    og.gain.setValueAtTime(0.0001, at);
    og.gain.exponentialRampToValueAtTime(Math.max(0.0002, level * 0.55), at + 0.006);
    og.gain.exponentialRampToValueAtTime(0.0001, at + 0.1);
    osc.connect(og);
    og.connect(out);
    osc.start(at);
    osc.stop(at + 0.14);
  }

  /** Four-beat transverse gallop with gathered flight after the lead. */
  private fireGallop(at: number, tone: number, level: number, state: DriveState) {
    const stride = 0.58 - Math.min(0.2, state.load * 0.22);
    // Relative footfalls: RH, LH, RF, LF then silence until next stride.
    const pattern = [0, 0.16, 0.3, 0.46];
    pattern.forEach((offset, i) => {
      this.hoof(at + offset * stride * 2, tone * (i < 2 ? 0.9 : 1.08), level * 0.9, i === 3);
    });
  }

  /** Water displaced by a hull: a broadband wash with a low slap underneath. */
  private fireSplash(at: number, tone: number, level: number, state: DriveState) {
    const ctx = this.ctx;
    const out = this.bus();
    if (!ctx || !out) return;
    const dur = 0.32 + state.load * 0.2;

    const src = ctx.createBufferSource();
    src.buffer = this.getNoise(ctx, "pink");
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 0.5;
    bp.frequency.setValueAtTime(tone * 0.6, at);
    bp.frequency.exponentialRampToValueAtTime(tone * 2.4, at + dur * 0.7);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(level, at + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(out);
    src.start(at);
    src.stop(at + dur + 0.05);

    const thump = ctx.createOscillator();
    const tg = ctx.createGain();
    thump.type = "sine";
    thump.frequency.setValueAtTime(90, at);
    thump.frequency.exponentialRampToValueAtTime(48, at + 0.16);
    tg.gain.setValueAtTime(0.0001, at);
    tg.gain.exponentialRampToValueAtTime(Math.max(0.0002, level * 0.8), at + 0.01);
    tg.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
    thump.connect(tg);
    tg.connect(out);
    thump.start(at);
    thump.stop(at + 0.26);
  }

  /** Timber under load: a slow, pitch-bending groan from a wooden cart. */
  private fireCreak(at: number, tone: number, level: number, step: number) {
    const ctx = this.ctx;
    const out = this.bus();
    if (!ctx || !out) return;
    const dur = 0.55;
    const osc = ctx.createOscillator();
    const bp = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    const wobble = ctx.createOscillator();
    const wobbleDepth = ctx.createGain();

    osc.type = "sawtooth";
    const up = step % 2 === 0;
    osc.frequency.setValueAtTime(tone * (up ? 0.85 : 1.15), at);
    osc.frequency.linearRampToValueAtTime(tone * (up ? 1.2 : 0.8), at + dur);

    wobble.type = "sine";
    wobble.frequency.value = 7 + (step % 3);
    wobbleDepth.gain.value = 22;
    wobble.connect(wobbleDepth);
    wobbleDepth.connect(osc.detune);

    bp.type = "bandpass";
    bp.frequency.value = tone * 3.2;
    bp.Q.value = 6;

    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(level, at + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);

    osc.connect(bp);
    bp.connect(gain);
    gain.connect(out);
    osc.start(at);
    wobble.start(at);
    osc.stop(at + dur + 0.05);
    wobble.stop(at + dur + 0.05);
  }

  /**
   * A laugh: a run of vowel-shaped "ha" syllables on a falling pitch, built from
   * a buzzing source through two formant filters.
   */
  private fireLaugh(at: number, tone: number, level: number, state: DriveState) {
    const ctx = this.ctx;
    const out = this.bus();
    if (!ctx || !out) return;
    const joy = Math.min(
      1,
      state.throttle * 0.65 + Math.max(0, state.acceleration / 3.5) * 0.9 + state.load * 0.35,
    );
    const syllables = 3 + Math.round(joy * 5);
    const spacing = 0.16 - joy * 0.07;

    for (let i = 0; i < syllables; i += 1) {
      const t0 = at + i * spacing;
      const pitch = tone * (1.14 - i * 0.05) * (1 + joy * 0.5);
      const osc = ctx.createOscillator();
      const f1 = ctx.createBiquadFilter();
      const f2 = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(pitch * 1.08, t0);
      osc.frequency.exponentialRampToValueAtTime(pitch * 0.9, t0 + spacing * 0.8);

      f1.type = "bandpass";
      f1.frequency.value = 780;
      f1.Q.value = 5.5;
      f2.type = "bandpass";
      f2.frequency.value = 1250;
      f2.Q.value = 7;

      const amp = level * (0.55 + joy * 1.05) * (i === 0 ? 1.05 : 0.9 - i * 0.06);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, amp), t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + spacing * 0.88);

      osc.connect(f1);
      f1.connect(f2);
      f2.connect(gain);
      gain.connect(out);
      osc.start(t0);
      osc.stop(t0 + spacing + 0.02);

      const br = ctx.createBufferSource();
      br.buffer = this.getNoise(ctx, "pink");
      br.loop = true;
      const hp = ctx.createBiquadFilter();
      hp.type = "bandpass";
      hp.frequency.value = 2100;
      hp.Q.value = 1.2;
      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.0001, t0);
      bg.gain.exponentialRampToValueAtTime(Math.max(0.0002, amp * 0.4), t0 + 0.012);
      bg.gain.exponentialRampToValueAtTime(0.0001, t0 + spacing * 0.7);
      br.connect(hp);
      hp.connect(bg);
      bg.connect(out);
      br.start(t0);
      br.stop(t0 + spacing + 0.02);
    }
  }

  /** Generic filtered-noise burst for clack (wheel on stone) and chug (steam). */
  private fireBurst(kind: string, at: number, tone: number, level: number, step: number) {
    const ctx = this.ctx;
    const out = this.bus();
    if (!ctx || !out) return;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoise(ctx, kind === "clack" ? "white" : "pink");
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = kind === "clack" ? "bandpass" : "lowpass";
    bp.frequency.setValueAtTime(tone * (step % 2 ? 0.85 : 1.15), at);
    bp.Q.value = kind === "clack" ? 9 : 1.2;
    const decay = kind === "clack" ? 0.06 : 0.22;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), at + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(out);
    src.start(at);
    src.stop(at + decay + 0.05);

    if (kind === "clack") {
      // stone ring underneath an iron-rimmed wheel
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(tone * 1.9, at);
      og.gain.setValueAtTime(0.0001, at);
      og.gain.exponentialRampToValueAtTime(Math.max(0.0002, level * 0.4), at + 0.004);
      og.gain.exponentialRampToValueAtTime(0.0001, at + 0.12);
      osc.connect(og);
      og.connect(out);
      osc.start(at);
      osc.stop(at + 0.16);
    }

    if (kind === "chug") {
      // piston thump under the steam puff
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(tone * 0.45, at);
      osc.frequency.exponentialRampToValueAtTime(tone * 0.22, at + 0.1);
      og.gain.setValueAtTime(0.0001, at);
      og.gain.exponentialRampToValueAtTime(Math.max(0.0002, level * 0.7), at + 0.008);
      og.gain.exponentialRampToValueAtTime(0.0001, at + 0.14);
      osc.connect(og);
      og.connect(out);
      osc.start(at);
      osc.stop(at + 0.18);
    }
  }

  /* --------------------------------------------------------------- signals */

  private scheduleSignal(clock: SignalClock, state: DriveState) {
    const ctx = this.ctx;
    if (!ctx || !this.accents) return;
    if (ctx.currentTime < clock.next) return;
    const spec = clock.spec;
    const at = ctx.currentTime + 0.05;
    this.fireSignal(spec, at, state);
    const pace = spec.speedLinked ? 1 / (0.5 + state.load * 1.4) : 1;
    const jitter = (audioRandom() - 0.5) * 2 * (spec.jitter ?? 0);
    clock.next = ctx.currentTime + Math.max(4, spec.everySeconds * pace + jitter);
  }

  private fireSignal(spec: SignalSpec, at: number, state: DriveState) {
    const ctx = this.ctx;
    const out = this.bus();
    if (!ctx || !out) return;
    const { kind, tone, level } = spec;

    if (isSpookyKind(kind)) {
      fireSpooky(ctx, out, kind, at, tone, level);
      return;
    }

    if (kind === "laugh") {
      this.fireLaugh(at, tone, level, state);
      return;
    }

    if (kind === "hohoho") {
      // deep, warm and slow: three descending "ho" syllables
      for (let i = 0; i < 3; i += 1) {
        const t0 = at + i * 0.34;
        const osc = ctx.createOscillator();
        const f1 = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(tone * (1 - i * 0.06), t0);
        osc.frequency.linearRampToValueAtTime(tone * (0.88 - i * 0.06), t0 + 0.3);
        f1.type = "bandpass";
        f1.frequency.value = 480; // "oh" formant
        f1.Q.value = 5;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(level, t0 + 0.06);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.3);
        osc.connect(f1);
        f1.connect(gain);
        gain.connect(out);
        osc.start(t0);
        osc.stop(t0 + 0.34);
      }
      return;
    }

    if (kind === "horn") {
      // ship's horn: stacked low partials with a slow swell and long tail
      const dur = 3.4;
      [1, 1.5, 2.02, 3.01].forEach((ratio, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i === 0 ? "sawtooth" : "sine";
        osc.frequency.setValueAtTime(tone * ratio * 0.98, at);
        osc.frequency.linearRampToValueAtTime(tone * ratio, at + 0.6);
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.linearRampToValueAtTime(level / (i + 1.3), at + 0.55);
        gain.gain.setValueAtTime(level / (i + 1.3), at + dur - 1.2);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
        osc.connect(gain);
        gain.connect(out);
        osc.start(at);
        osc.stop(at + dur + 0.1);
      });
      return;
    }

    if (kind === "whistle") {
      const dur = 1.5;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const air = ctx.createBufferSource();
      const hp = ctx.createBiquadFilter();
      const ag = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(tone * 0.94, at);
      osc.frequency.linearRampToValueAtTime(tone, at + 0.3);
      osc.frequency.linearRampToValueAtTime(tone * 0.9, at + dur);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(level, at + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      osc.connect(gain);
      gain.connect(out);
      air.buffer = this.getNoise(ctx, "white");
      air.loop = true;
      hp.type = "highpass";
      hp.frequency.value = tone * 1.5;
      ag.gain.setValueAtTime(0.0001, at);
      ag.gain.exponentialRampToValueAtTime(level * 0.5, at + 0.16);
      ag.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      air.connect(hp);
      hp.connect(ag);
      ag.connect(out);
      osc.start(at);
      air.start(at);
      osc.stop(at + dur + 0.1);
      air.stop(at + dur + 0.1);
      return;
    }

    if (kind === "seagull") {
      for (let i = 0; i < 3; i += 1) {
        const t0 = at + i * 0.26;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(tone * 0.8, t0);
        osc.frequency.exponentialRampToValueAtTime(tone * 1.6, t0 + 0.07);
        osc.frequency.exponentialRampToValueAtTime(tone * 0.7, t0 + 0.2);
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = tone * 1.4;
        bp.Q.value = 4;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(level, t0 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
        osc.connect(bp);
        bp.connect(gain);
        gain.connect(out);
        osc.start(t0);
        osc.stop(t0 + 0.26);
      }
      return;
    }

    if (kind === "whip") {
      const src = ctx.createBufferSource();
      src.buffer = this.getNoise(ctx, "white");
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.Q.value = 2.5;
      bp.frequency.setValueAtTime(tone * 0.5, at);
      bp.frequency.exponentialRampToValueAtTime(tone * 2.2, at + 0.05);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(level, at + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
      src.connect(bp);
      bp.connect(gain);
      gain.connect(out);
      src.start(at);
      src.stop(at + 0.26);
      return;
    }

    if (kind === "neigh") {
      // a whinny: a bright vibrato tone that falls away into breath
      const dur = 0.9;
      const osc = ctx.createOscillator();
      const vib = ctx.createOscillator();
      const vibDepth = ctx.createGain();
      const bp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(tone * 1.3, at);
      osc.frequency.exponentialRampToValueAtTime(tone * 0.72, at + dur);
      vib.type = "sine";
      vib.frequency.value = 18;
      vibDepth.gain.value = 90;
      vib.connect(vibDepth);
      vibDepth.connect(osc.detune);
      bp.type = "bandpass";
      bp.frequency.value = tone * 3;
      bp.Q.value = 3;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(level, at + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      osc.connect(bp);
      bp.connect(gain);
      gain.connect(out);
      osc.start(at);
      vib.start(at);
      osc.stop(at + dur + 0.05);
      vib.stop(at + dur + 0.05);
      return;
    }

    // beam: a soft sci-fi sweep
    const dur = 1.1;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    osc.type = "sine";
    osc.frequency.setValueAtTime(tone * 0.5, at);
    osc.frequency.exponentialRampToValueAtTime(tone * 2, at + dur * 0.8);
    lp.type = "lowpass";
    lp.frequency.value = tone * 4;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + 0.3);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(out);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }

  /** Fires a profile's signature one-shot on demand (used by the Studio). */
  demoSignal(spec: SignalSpec, state: DriveState) {
    const ctx = this.ctx;
    if (!ctx) return;
    this.fireSignal(spec, ctx.currentTime + 0.05, state);
  }

  /* -------------------------------------------------------------- teardown */

  private teardownVoices() {
    this.disposeRecordedBed();
    this.improved?.dispose();
    this.improved = null;
    this.dynamicDrive?.dispose();
    this.dynamicDrive = null;
    this.symphony?.dispose();
    this.symphony = null;
    this.backgroundMusic?.dispose();
    this.backgroundMusic = null;
    this.siren?.dispose();
    this.siren = null;
    this.sleighBells?.dispose();
    this.sleighBells = null;
    this.christmasBells?.dispose();
    this.christmasBells = null;
    this.sleighRunner?.dispose();
    this.sleighRunner = null;
    this.sleighJingles?.dispose();
    this.sleighJingles = null;
    this.sleighSong?.dispose();
    this.sleighSong = null;
    this.jetAirfield?.dispose();
    this.jetAirfield = null;
    this.fusion?.dispose();
    this.fusion = null;
    this.eraJourney?.dispose();
    this.eraJourney = null;
    this.world?.dispose();
    this.world = null;
    this.retroArcade?.dispose();
    this.retroArcade = null;
    this.hybrid?.dispose();
    this.hybrid = null;
    this.coyote?.dispose();
    this.coyote = null;
    this.snowmobile?.dispose();
    this.snowmobile = null;
    this.disposeEngineLayers();
    this.voices.forEach(({ osc }) => {
      try {
        osc.stop();
      } catch {
        /* already stopped */
      }
    });
    this.voices = [];
    if (this.noise) {
      try {
        this.noise.src.stop();
      } catch {
        /* already stopped */
      }
      this.noise = null;
    }
    if (this.lfo) {
      try {
        this.lfo.osc.stop();
      } catch {
        /* already stopped */
      }
      this.lfo = null;
    }
    this.textures.forEach(({ src, lfo, extra }) => {
      for (const x of extra ?? []) {
        try {
          x.stop();
        } catch {
          /* already stopped */
        }
      }
      try {
        src.stop();
      } catch {
        /* already stopped */
      }
      try {
        lfo?.osc.stop();
      } catch {
        /* already stopped */
      }
    });
    this.textures = [];
    this.rhythms = [];
    this.signals = [];
  }

  async stop() {
    const ctx = this.ctx;
    if (!ctx) return;
    if (this.swapTimer) clearTimeout(this.swapTimer);
    this.swapTimer = null;
    this.swapping = false;
    this.hybridLoadController?.abort();
    this.hybridLoadController = null;
    if (this.master) this.master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.2);
    await new Promise((r) => setTimeout(r, 380));
    this.releaseGraph();
    if (!this.routedVoice && "close" in ctx && typeof ctx.close === "function") await ctx.close();
  }

  disposeRoutedVoice() {
    if (!this.routedVoice || !this.ctx) return;
    this.releaseGraph();
  }

  private releaseGraph() {
    if (this.swapTimer) clearTimeout(this.swapTimer);
    this.swapTimer = null;
    this.swapping = false;
    this.hybridLoadController?.abort();
    this.hybridLoadController = null;
    this.stopSnippetBeds();
    this.snippets = [];
    this.teardownVoices();
    this.live()?.removeEventListener("statechange", this.onStateChange);
    this.gestureResumeCleanup?.();
    this.duck?.disconnect();
    this.profileBus?.dispose();
    this.ctx = null;
    this.master = null;
    this.duck = null;
    this.cabinIn = null;
    this.cabinLow = null;
    this.cabinMid = null;
    this.cabinHigh = null;
    this.peakProtect?.dispose();
    this.peakProtect = null;
    this.boostGain = null;
    this.roadLoudnessGain = null;
    this.roadLoudnessBass = null;
    this.calmCabinBed?.dispose();
    this.calmCabinBed = null;
    this.roadCabinLastTime = 0;
    this.makeupGain = null;
    this.makeupLimiter = null;
    this.appliedMakeupDb = null;
    this.limiter = null;
    this.analyser = null;
    this.meterBuffer = null;
    this.preAnalyser = null;
    this.preMeterBuffer = null;
    this.body = null;
    this.accents = null;
    this.beds = null;
    this.filter = null;
    this.layers = {};
    this.reverb = null;
    this.reverbDamp = null;
    this.wet = null;
    this.profile = null;
    this.profileBus = null;
  }
}
