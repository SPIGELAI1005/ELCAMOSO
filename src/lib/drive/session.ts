import type { EraJourneyStatus } from "@/lib/sound/era-journey";
import { PENDING_DRIVE_KEY } from "@/lib/inbox/inbox";
import {
  applyDemoDriveOverrides,
  tickDemoSpeed,
  DEMO_DEFAULTS,
  type DemoControls,
  type DemoSelector,
} from "@/lib/drive/demo-physics";
import { withPersonalityTransmission } from "@/lib/drive/drivetrain-resolve";
import { computeDriveState, IDLE_STATE, type DriveState } from "@/lib/drive/model";
import {
  AdaptiveTraceSampler,
  getJourneyRepository,
  shouldCaptureTrace,
  shouldPlayLiveAudio,
  type DriveOutputMode,
  type JourneyReplaySource,
  type JourneyTraceV1,
} from "@/lib/journey-trace";
import {
  createSensorFusion,
  markPhoneRelayLost,
  markPhoneRelayRestored,
  phoneRelayMotionSample,
  pushMotionSample,
  resetSensorFusion,
  tickSensorFusion,
  type SensorFusionState,
} from "@/lib/motion/sensor-fusion";
import {
  createMotionCaptureProvider,
  importNativeJourneys,
  IDLE_CAPTURE_STATUS,
  type CaptureQuality,
  type MotionCaptureStatus,
} from "@/lib/motion-capture";
import {
  cancelPhoneRelayGrace,
  createRelayGraceState,
  schedulePhoneRelayGrace,
} from "@/lib/motion/motion-relay-resilience";
import {
  createVehicleTelemetryProvider,
  getTeslaFleetTelemetryProvider,
  mapTeslaFleetSignalsToMotionSample,
  type TeslaFleetTelemetryRecord,
  type VehicleTelemetryProvider,
} from "@/lib/motion/vehicle-telemetry";
import type { RelayMotionMessage } from "@/lib/motion/relay-sample";
import type { RelayTelemetryMessage } from "@/lib/motion/relay-telemetry";
import type { MotionSample, VehicleMotionState } from "@/lib/motion/types";
import { collectDriveDiagnostics } from "@/lib/diagnostics/collect";
import { buildDiagnosticsSessionExport } from "@/lib/diagnostics/export";
import { DiagnosticsSessionRecorder } from "@/lib/diagnostics/recorder";
import type {
  DriveDiagnosticsFrame,
  DiagnosticsSessionExport,
  DiagnosticsSessionMeta,
} from "@/lib/diagnostics/types";
import { MotionPipelineTracker, type MotionPipelineMetrics } from "@/lib/motion/pipeline-metrics";
import {
  deriveMotionState,
  IDLE_MOTION,
  isDrivingSafetySpeed,
  type MotionState,
} from "@/lib/drive/motion-energy";
import { intensityCeiling } from "@/lib/drive/safety";
import { matchRule, type AutoRule, type AutoRulesMode, type ProfileRule } from "@/lib/drive/rules";
import { ContextClassifier, predictState, type DriveContext } from "@/lib/drive/context";
import { evaluateProfileRules } from "@/lib/drive/profile-rules";
import {
  DEFAULT_CABIN_EQ,
  DEFAULT_SHIFT_FEEL,
  type CabinEq,
  type ShiftFeel,
} from "@/lib/drive/types-extra";
import {
  TraceRecorder,
  saveTrace,
  type DriveTrace,
  type TraceAggregates,
} from "@/lib/drive/traces";
import { summariseJourneyFromTrace, saveJourney, type JourneySummary } from "@/lib/journey";
import type { MeterReading, SoundEngine } from "@/lib/sound/engine";
import { loadSoundEngine, prefetchSoundEngine } from "@/lib/sound/engine-load";
import {
  DEFAULT_CALM_CABIN,
  DEFAULT_MATCH_VOLUME_TO_SPEED,
  DEFAULT_MATCH_VOLUME_TO_SPEED_INTENSITY,
  DEFAULT_NOISE_MASKING,
  effectiveNoiseMaskingAudio,
  sanitizeRoadLoudnessIntensity,
  type RoadLoudnessIntensity,
} from "@/lib/sound/road-cabin";
import { allProfiles, getProfile } from "@/lib/sound/profiles";
import { LOCKED_PROFILE_PREVIEW_SECONDS } from "@/lib/sound/profile-access-config";
import { resolveVisibleProfileId } from "@/lib/sound/admin-only-profiles";
import { driveStateFromPowertrain } from "@/lib/powertrain/adapters/drive-state";
import {
  powertrainProfileForSound,
  supportsDynamicDrive,
} from "@/lib/powertrain/adapters/profile-map";
import { vehicleMotionFromDrive } from "@/lib/powertrain/adapters/vehicle-motion";
import { PowertrainSimulator } from "@/lib/powertrain/simulator";
import {
  dynamicDriveExtrasActive,
  shouldUseDynamicPowertrainFromSessionConfig,
} from "@/lib/powertrain/dynamic-powertrain-gate";
import type { PowertrainProfile } from "@/lib/powertrain/types-config";
import type { ProfileTuning, Playlist } from "@/lib/drive/settings";
import { DEFAULT_LAYER_MIX, normalizeMix, type LayerMix } from "@/lib/sound/environments";
import type { SoundSnippet } from "@/lib/sound/snippets";
import { reportAudioError } from "@/lib/telemetry/crashes";
import { trackEvent } from "@/lib/telemetry/analytics";

export { prefetchSoundEngine };

/** Consumer-facing Drive status (technical detail stays on /debug). */
export type DriveProductStatus =
  | "idle"
  | "sound-active"
  | "vehicle-connected"
  | "gps-only"
  | "weak-signal"
  | "sound-paused"
  | "simulation";

export function driveProductLabel(status: DriveProductStatus): string {
  switch (status) {
    case "sound-active":
      return "Sound Active";
    case "vehicle-connected":
      return "Vehicle Connected";
    case "gps-only":
      return "GPS Only";
    case "weak-signal":
      return "Weak Signal";
    case "sound-paused":
      return "Sound Paused";
    case "simulation":
      return "Simulation";
    default:
      return "";
  }
}

/** Brief hide (notification shade) should not kill Drive audio immediately. */
const DRIVE_HIDE_GRACE_MS = 2800;

export type SessionKind = "idle" | "drive" | "demo" | "audition" | "replay" | "ab";
export type SessionStatus = "idle" | "starting" | "running" | "error" | "suspended";

export type { DemoControls, DemoSelector } from "@/lib/drive/demo-physics";
export { DEMO_DEFAULTS } from "@/lib/drive/demo-physics";

export interface AudioPerf {
  baseLatencyMs: number;
  outputLatencyMs: number;
  updateMs: number;
  loadPct: number;
  underruns: number;
  driftMs: number;
}

export const IDLE_PERF: AudioPerf = {
  baseLatencyMs: 0,
  outputLatencyMs: 0,
  updateMs: 0,
  loadPct: 0,
  underruns: 0,
  driftMs: 0,
};

export interface SessionSnapshot {
  kind: SessionKind;
  status: SessionStatus;
  error: string | null;
  state: DriveState;
  motion: MotionState;
  productStatus: DriveProductStatus;
  safetyMode: boolean;
  profileId: string;
  profileName: string;
  eraJourney?: EraJourneyStatus | null;
  meter: MeterReading | null;
  demo: DemoControls;
  auditionKmh: number;
  ducking: boolean;
  ab: { a: string; b: string; active: "a" | "b" } | null;
  cockpit: boolean;
  lastTraceId: string | null;
  lastJourneyId: string | null;
  /** JourneyTraceV1 id when Silent / Live+Capture recorded */
  lastJourneyTraceId: string | null;
  lastAggregates: TraceAggregates | null;
  perf: AudioPerf;
  context: DriveContext;
  rulesHeld: boolean;
  suggestedProfileId: string | null;
  playlistTripMs: number;
  pipeline: MotionPipelineMetrics;
  driveOutputMode: DriveOutputMode;
  /** Browser hid the page during capture */
  capturePausedByBrowser: boolean;
  /** Offer "Still driving?" after long stationary */
  suggestFinishJourney: boolean;
  recordingElapsedMs: number;
  recordingDistanceM: number;
  /** Journey replay playhead (ms) when active */
  journeyReplayPlayheadMs: number;
  journeyReplayPaused: boolean;
  nativeCapture: MotionCaptureStatus;
  journeyRecovered: boolean;
}

type Listener = () => void;

export interface SessionConfig {
  profileId: string;
  volume: number;
  profileGain: number;
  outputBoostDb: number;
  noiseMasking: boolean;
  /** True only when the current user is signed in. Defaults false until SessionBridge syncs. */
  noiseMaskingAllowed: boolean;
  /** Same requireAdmin check as /admin and RUMOSO. Defaults false until SessionBridge syncs. */
  isAdmin: boolean;
  matchVolumeToSpeed: boolean;
  matchVolumeToSpeedIntensity: RoadLoudnessIntensity;
  calmCabin: boolean;
  bodyCharacter: number;
  mechanicalCharacter: number;
  tuning?: ProfileTuning;
  motionSensitivity: number;
  motionNoiseFloor: number;
  environmentId?: string;
  mix?: LayerMix;
  snippets?: SoundSnippet[];
  cabinEq: CabinEq;
  shiftFeel: ShiftFeel;
  /** Artistic City / Touring / Sport / legacy shift-map preset. */
  shiftMapPreset?: import("@/lib/powertrain/shift-presets").ShiftMapPresetId;
  autoRules: AutoRule[];
  autoRulesMode: AutoRulesMode;
  playlists: Playlist[];
  latencyCompMs: number;
  profileRules: Record<string, ProfileRule[]>;
  /** rules attached to the active custom sound */
  activeProfileRules: ProfileRule[];
  /** Dynamic Drive premium extras: rev-match, overrun / turbo / pop transients, shift feel. */
  dynamicDrive: boolean;
  /**
   * FREE virtual_transmission entitlement: PowertrainSimulator gears + RPM on live Drive
   * even without Dynamic Drive. Legacy computeDriveState only when both flags are false.
   */
  virtualTransmission: boolean;
  /** Tesla Fleet Telemetry adapter (optional server bridge). */
  teslaFleetTelemetry: boolean;
  /** live | capture | live-and-capture */
  driveOutputMode: DriveOutputMode;
  captureQuality: CaptureQuality;
}

const UI_MS = 80;

/** Content fingerprint so syncConfig can skip no-op identity churn. */
function configFingerprint(c: SessionConfig): string {
  return JSON.stringify({
    profileId: c.profileId,
    volume: c.volume,
    profileGain: c.profileGain,
    outputBoostDb: c.outputBoostDb,
    noiseMasking: c.noiseMasking,
    noiseMaskingAllowed: c.noiseMaskingAllowed,
    isAdmin: c.isAdmin,
    matchVolumeToSpeed: c.matchVolumeToSpeed,
    matchVolumeToSpeedIntensity: c.matchVolumeToSpeedIntensity,
    calmCabin: c.calmCabin,
    bodyCharacter: c.bodyCharacter,
    mechanicalCharacter: c.mechanicalCharacter,
    tuning: c.tuning,
    motionSensitivity: c.motionSensitivity,
    motionNoiseFloor: c.motionNoiseFloor,
    environmentId: c.environmentId,
    mix: c.mix,
    cabinEq: c.cabinEq,
    shiftFeel: c.shiftFeel,
    shiftMapPreset: c.shiftMapPreset ?? "legacy",
    autoRules: c.autoRules,
    autoRulesMode: c.autoRulesMode,
    playlists: c.playlists,
    latencyCompMs: c.latencyCompMs,
    profileRules: c.profileRules,
    activeProfileRules: c.activeProfileRules,
    dynamicDrive: c.dynamicDrive,
    virtualTransmission: c.virtualTransmission,
    teslaFleetTelemetry: c.teslaFleetTelemetry,
    driveOutputMode: c.driveOutputMode,
    captureQuality: c.captureQuality,
    snippets: c.snippets?.map((s) => ({
      id: s.id,
      name: s.name,
      trigger: s.trigger,
      level: s.level,
      dataLen: s.dataUrl?.length ?? 0,
    })),
  });
}

class DriveSession {
  private engine: SoundEngine | null = null;
  private engineB: SoundEngine | null = null;
  /** Serializes fade/close work so rapid Stop → Play cannot overlap graphs. */
  private audioTeardown: Promise<void> = Promise.resolve();
  private listeners = new Set<Listener>();
  private raf: number | null = null;
  private lastTick = 0;
  private lastUi = 0;
  private gpsAt = 0;
  private hideTimer: ReturnType<typeof setTimeout> | null = null;
  private wakeReleaseHandler: (() => void) | null = null;
  private speed = 0;
  private state: DriveState = IDLE_STATE;
  private motion: MotionState = IDLE_MOTION;
  private kind: SessionKind = "idle";
  private status: SessionStatus = "idle";
  private error: string | null = null;
  private hasImu = false;
  private simulatedDrive = false;
  private demo: DemoControls = { ...DEMO_DEFAULTS };
  private auditionKmh = 60;
  private beginning = 0;
  private catalogRequestGeneration = 0;
  private catalogPreview: {
    base: SessionConfig;
    context: AudioContext | null;
    timer: ReturnType<typeof setTimeout>;
    work: Promise<void>;
  } | null = null;
  /** Optional full DriveState override for Symphony / experience demos (audition only). */
  private auditionDriveOverride: DriveState | null = null;
  private ducking = false;
  private cockpit = false;
  private ab: SessionSnapshot["ab"] = null;
  private replay: DriveTrace | null = null;
  private replayIndex = 0;
  private journeyReplay: JourneyReplaySource | null = null;
  private journeyTrace: JourneyTraceV1 | null = null;
  private journeyReplayPaused = false;
  private journeyAbProfileB: string | null = null;
  private journeyAbSourceB: JourneyReplaySource | null = null;
  private driveStartedAt = 0;
  private recorder = new TraceRecorder();
  private wake: WakeLockSentinel | null = null;
  private lastRuleId: string | null = null;
  private lastTraceId: string | null = null;
  private lastJourneyId: string | null = null;
  private lastJourneyTraceId: string | null = null;
  private lastJourney: JourneySummary | null = null;
  private lastAggregates: TraceAggregates | null = null;
  private journeySampler: AdaptiveTraceSampler | null = null;
  private motionCaptureProvider = createMotionCaptureProvider();
  private nativeCapture: MotionCaptureStatus = {
    ...IDLE_CAPTURE_STATUS,
    backgroundCapable: this.motionCaptureProvider.ownsJourneyPersistence,
  };
  private journeyRecovered = false;
  private captureStatusReadAt = 0;
  private capturePausedByBrowser = false;
  private suggestFinishJourney = false;
  private recordingDistanceM = 0;
  private underruns = 0;
  private lastAudioTime = 0;
  private perf: AudioPerf = IDLE_PERF;
  private classifier = new ContextClassifier();
  private context: DriveContext = "city";
  private rulesHeld = false;
  private suggestedProfileId: string | null = null;
  private playlistTripStartedAt = 0;
  private playlistSegmentIndex = 0;
  private ruleLatched = new Set<string>();
  private baseMix: LayerMix = normalizeMix(undefined);
  private config: SessionConfig = {
    profileId: "gt-v8",
    volume: 0.35,
    profileGain: 1,
    outputBoostDb: 0,
    noiseMasking: DEFAULT_NOISE_MASKING,
    noiseMaskingAllowed: false,
    isAdmin: false,
    matchVolumeToSpeed: DEFAULT_MATCH_VOLUME_TO_SPEED,
    matchVolumeToSpeedIntensity: DEFAULT_MATCH_VOLUME_TO_SPEED_INTENSITY,
    calmCabin: DEFAULT_CALM_CABIN,
    bodyCharacter: 0.5,
    mechanicalCharacter: 0.5,
    motionSensitivity: 1,
    motionNoiseFloor: 0,
    cabinEq: DEFAULT_CABIN_EQ,
    shiftFeel: DEFAULT_SHIFT_FEEL,
    shiftMapPreset: "legacy",
    autoRules: [],
    autoRulesMode: "off",
    playlists: [],
    latencyCompMs: 0,
    profileRules: {},
    activeProfileRules: [],
    dynamicDrive: false,
    virtualTransmission: false,
    teslaFleetTelemetry: false,
    driveOutputMode: "live",
    captureQuality: "balanced",
  };
  private vehicleTelemetryProvider: VehicleTelemetryProvider | null = null;
  private vehicleTelemetryUnsub: (() => void) | null = null;
  private powertrainSim: PowertrainSimulator | null = null;
  private powertrainSoundProfileId: string | null = null;
  /** After a mid-drive profile change, seed the new powertrain at current speed. */
  private pendingPowertrainWarmStart: { speedKmh: number; throttle: number } | null = null;
  private sensorFusion: SensorFusionState = createSensorFusion();
  private lastVehicleMotion = vehicleMotionFromDrive({
    speedMps: 0,
    accelerationMps2: 0,
    timestamp: 0,
  });
  private lastFusionIngestAt = 0;
  private relayGrace = createRelayGraceState();
  private pipeline = new MotionPipelineTracker();
  private diagnosticsRecorder = new DiagnosticsSessionRecorder();
  private debugDriveDiagnostics = false;
  private diagnosticsRecordAt = 0;
  private lastUiFingerprint = "";
  private lastCoreUiFingerprint = "";
  private uiAuxSkipTicks = 0;
  private cached: SessionSnapshot | null = null;
  /** AudioContext created/resumed during pointerdown; handed to the next begin(). */
  private gestureAudioContext: AudioContext | null = null;

  /** PowertrainSimulator gears - FREE virtual transmission, Dynamic Drive, and Demo. */
  private powertrainSimActive(profile: ReturnType<typeof getProfile>): boolean {
    return shouldUseDynamicPowertrainFromSessionConfig({
      supportsVirtualTransmission: supportsDynamicDrive(profile),
      configDynamicDrive: this.config.dynamicDrive,
      configVirtualTransmission: this.config.virtualTransmission,
      sessionKind: this.kind,
    });
  }

  /** Premium Dynamic Drive extras (rev-match, overrun / turbo transients). Demo previews them. */
  private dynamicDriveExtrasActive(): boolean {
    return dynamicDriveExtrasActive({
      configDynamicDrive: this.config.dynamicDrive,
      sessionKind: this.kind,
    });
  }

  /** Powertrain profile for the simulator - rev-match is a Drive+ extra on live Drive. */
  private powertrainProfileForSession(profile: ReturnType<typeof getProfile>): PowertrainProfile {
    const base = powertrainProfileForSound(profile);
    if (this.dynamicDriveExtrasActive()) return base;
    return {
      ...base,
      transmission: {
        ...base.transmission,
        shift: { ...base.transmission.shift, revMatchEnabled: false },
      },
    };
  }

  private syncEngineDriveTier(profile: ReturnType<typeof getProfile>) {
    this.engine?.setDynamicDriveEnabled(this.powertrainSimActive(profile));
    this.engine?.setAdvancedTransientsEnabled(this.dynamicDriveExtrasActive());
    this.engine?.setShiftIntensity(this.config.shiftFeel.shiftIntensity ?? 0.72);
  }

  /**
   * Call synchronously from a user-activation handler (pointerdown / click)
   * before any await. Browsers block AudioContext.resume() once the gesture
   * stack unwinds - Home “Hold to accelerate” must prime audio here.
   */
  primeAudioFromUserGesture(): void {
    if (typeof window === "undefined") return;
    try {
      const AudioCtx =
        window.AudioContext ??
        (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.gestureAudioContext || this.gestureAudioContext.state === "closed") {
        this.gestureAudioContext = new AudioCtx({ latencyHint: "playback" });
      }
      const ctx = this.gestureAudioContext;
      if (ctx.state === "suspended") void ctx.resume();
    } catch {
      this.gestureAudioContext = null;
    }
  }

  snapshot(): SessionSnapshot {
    if (!this.cached) this.cached = this.read();
    return this.cached;
  }

  /** Analytics observes running, unmuted live rendering, never motion or samples. */
  getPlaybackAnalyticsSample() {
    if (
      this.status !== "running" ||
      this.ducking ||
      this.config.isAdmin ||
      (this.kind !== "drive" && this.kind !== "audition") ||
      (this.kind === "drive" &&
        (this.simulatedDrive || !shouldPlayLiveAudio(this.config.driveOutputMode)))
    )
      return null;
    const clockMs = this.engine?.getPlaybackClockMs?.(this.config.profileId);
    if (clockMs == null || !Number.isFinite(clockMs)) return null;
    return { profileId: this.config.profileId, kind: this.kind, clockMs };
  }

  private safeMeter(): MeterReading | null {
    try {
      return this.engine?.getMeter() ?? null;
    } catch {
      return null;
    }
  }

  private read(): SessionSnapshot {
    const profile = getProfile(this.config.profileId);
    const productStatus = this.resolveProductStatus();
    const safetyMode = this.readSafetyMode();
    return {
      kind: this.kind,
      status: this.status,
      error: this.error,
      state: this.state,
      motion: this.motion,
      productStatus,
      safetyMode,
      profileId: this.config.profileId,
      profileName: profile.name,
      eraJourney: this.engine?.getEraJourneyStatus?.() ?? null,
      meter: this.safeMeter(),
      demo: this.demo,
      auditionKmh: this.auditionKmh,
      ducking: this.ducking,
      ab: this.ab,
      cockpit: this.cockpit,
      lastTraceId: this.lastTraceId,
      lastJourneyId: this.lastJourneyId,
      lastJourneyTraceId: this.lastJourneyTraceId,
      lastAggregates: this.lastAggregates,
      perf: this.perf,
      context: this.context,
      rulesHeld: this.rulesHeld,
      suggestedProfileId: this.suggestedProfileId,
      playlistTripMs: this.playlistTripStartedAt
        ? Math.max(0, Date.now() - this.playlistTripStartedAt)
        : 0,
      pipeline: this.pipeline.snapshot(Date.now(), this.lastVehicleMotion.fallbackTier),
      driveOutputMode: this.config.driveOutputMode,
      capturePausedByBrowser: this.capturePausedByBrowser,
      suggestFinishJourney: this.suggestFinishJourney,
      recordingElapsedMs: this.driveStartedAt ? Math.max(0, Date.now() - this.driveStartedAt) : 0,
      recordingDistanceM: this.recordingDistanceM,
      journeyReplayPlayheadMs: this.journeyReplay?.getPlayheadMs() ?? 0,
      journeyReplayPaused: this.journeyReplayPaused,
      nativeCapture: this.nativeCapture,
      journeyRecovered: this.journeyRecovered,
    };
  }

  private resolveProductStatus(): DriveProductStatus {
    if (this.status === "idle" || this.kind === "idle") return "idle";
    if (this.status === "suspended" || this.ducking) return "sound-paused";
    if (
      this.kind === "demo" ||
      this.kind === "audition" ||
      this.kind === "ab" ||
      this.kind === "replay"
    ) {
      return "simulation";
    }
    if (this.status === "error") return "weak-signal";
    if (this.kind === "drive" && this.status === "running") {
      if (this.lastVehicleMotion.sourceHealth.vehicleTelemetry) {
        return "vehicle-connected";
      }
      if (!this.hasImu && this.gpsAt > 0) return "gps-only";
      const stale = this.gpsAt > 0 && performance.now() - this.gpsAt > 4000;
      if (stale || (this.gpsAt === 0 && this.status === "running")) return "weak-signal";
      return "sound-active";
    }
    if (this.status === "starting") return "sound-active";
    return "idle";
  }

  private noteMotion(state: DriveState, dt: number) {
    this.state = state;
    this.motion = deriveMotionState(state, this.motion.motionEnergy, dt);
  }

  subscribe(fn: Listener) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Quantized drive/powertrain fields - no analyser or pipeline reads. */
  private computeCoreUiFingerprint(): string {
    const s = this.state;
    const pt = s.powertrain;
    const parts: (string | number)[] = [
      this.kind,
      this.status,
      this.error ?? "",
      pt?.gear ?? s.gear,
      (pt?.shifting ?? s.isShifting) ? 1 : 0,
      Math.round((pt?.rpm ?? s.rpm) / 20),
      Math.round((s.speed * 3.6) / 2),
      Math.round(this.motion.motionEnergy * 16),
      Math.round(s.throttle * 8),
      Math.round(s.regen * 8),
      this.resolveProductStatus(),
      this.readSafetyMode() ? 1 : 0,
      this.rulesHeld ? 1 : 0,
      this.suggestedProfileId ?? "",
      this.ducking ? 1 : 0,
      this.cockpit ? 1 : 0,
      this.config.profileId,
    ];
    return parts.join("|");
  }

  /** Meter + pipeline fields (more expensive; throttled when core is stable). */
  private computeAuxUiFingerprint(): string {
    const parts: (string | number)[] = [];
    if (this.cockpit) {
      const pipe = this.pipeline.snapshot(Date.now(), this.lastVehicleMotion.fallbackTier);
      parts.push(
        pipe.networkHealth,
        pipe.seq ?? -1,
        Math.round(pipe.phoneSendHz),
        Math.round(pipe.fusionHz),
        pipe.fallbackTier ?? "",
      );
    }
    const meter = this.safeMeter();
    if (meter) {
      parts.push(Math.round(meter.peak * 16), Math.round(meter.rms * 16));
    }
    return parts.join("|");
  }

  /** Fingerprint of UI-visible fields; skips React emit when unchanged between UI ticks. */
  private computeUiFingerprint(): string {
    return `${this.computeCoreUiFingerprint()}|${this.computeAuxUiFingerprint()}`;
  }

  private readSafetyMode(): boolean {
    return (
      (this.status === "running" || this.status === "suspended") &&
      (this.kind === "drive" || this.kind === "demo") &&
      isDrivingSafetySpeed(this.state.speed)
    );
  }

  private emit() {
    this.lastUiFingerprint = this.computeUiFingerprint();
    this.cached = this.read();
    this.listeners.forEach((fn) => fn());
  }

  /** Throttled loop emit: high-frequency simulation does not force React updates. */
  private tryEmitUi() {
    const core = this.computeCoreUiFingerprint();
    const coreChanged = core !== this.lastCoreUiFingerprint;

    if (!coreChanged) {
      if (!this.cockpit) return;
      this.uiAuxSkipTicks += 1;
      // Pipeline/meter refresh ~320 ms when RPM/speed buckets are stable.
      if (this.uiAuxSkipTicks % 4 !== 0) return;
    } else {
      this.uiAuxSkipTicks = 0;
    }

    const fp = `${core}|${this.computeAuxUiFingerprint()}`;
    if (fp === this.lastUiFingerprint) {
      this.lastCoreUiFingerprint = core;
      return;
    }
    this.lastCoreUiFingerprint = core;
    this.lastUiFingerprint = fp;
    this.cached = this.read();
    this.listeners.forEach((fn) => fn());
  }

  private roadCabinPrefs() {
    const gated = effectiveNoiseMaskingAudio({
      isSignedIn: this.config.noiseMaskingAllowed,
      noiseMasking: this.config.noiseMasking,
      matchVolumeToSpeed: this.config.matchVolumeToSpeed,
      calmCabin: this.config.calmCabin,
    });
    return {
      matchVolumeToSpeed: gated.matchVolumeToSpeed,
      intensity: sanitizeRoadLoudnessIntensity(this.config.matchVolumeToSpeedIntensity),
      calmCabin: gated.calmCabin,
    };
  }

  private applyRoadCabinToEngines() {
    const prefs = this.roadCabinPrefs();
    this.engine?.setRoadCabinPrefs(prefs);
    this.engineB?.setRoadCabinPrefs(prefs);
  }

  syncConfig(next: Partial<SessionConfig>) {
    if (this.catalogPreview) {
      // Settings (the authorised Drive pick) continue updating independently.
      const lease = this.catalogPreview;
      lease.base = { ...lease.base, ...next };
      if (
        resolveVisibleProfileId(this.config.profileId, lease.base.isAdmin) !== this.config.profileId
      ) {
        this.stopCatalogPreview();
      } else {
        // Keep the preview's profile-specific mix/tuning isolated. Volume can
        // still be lowered or raised by the usual user-operated controls.
        if (next.volume !== undefined) {
          this.config.volume = next.volume;
          this.engine?.setVolume(next.volume);
        }
        return;
      }
    }
    const prevId = this.config.profileId;
    const prevEnv = this.config.environmentId;
    const merged: SessionConfig = { ...this.config, ...next };
    merged.profileId = resolveVisibleProfileId(merged.profileId, Boolean(merged.isAdmin));
    if (next.mix) merged.mix = normalizeMix(next.mix);

    // Skip emit when content is unchanged. Callers often pass fresh object
    // identities (e.g. getTuning() spreads) that would otherwise loop:
    // syncConfig → emit → re-render → new refs → syncConfig.
    if (configFingerprint(this.config) === configFingerprint(merged)) return;

    this.config = merged;
    this.sensorFusion.options.sensitivity = merged.motionSensitivity;
    this.sensorFusion.options.noiseFloor = merged.motionNoiseFloor;
    if (next.mix && merged.mix) this.baseMix = merged.mix;
    const profile = getProfile(this.config.profileId);
    // Prompt 08: pass UI volume and profile gain separately (no double attenuation).
    this.engine?.setVolume(this.config.volume);
    this.engine?.setProfileGain(this.config.profileGain);
    this.engine?.setOutputBoostDb(this.config.outputBoostDb);
    this.applyRoadCabinToEngines();
    this.engine?.setCharacterFeel(this.config.bodyCharacter, this.config.mechanicalCharacter);
    this.engine?.setIntensityCeiling(intensityCeiling(profile));
    if (merged.profileId !== prevId) {
      // Preserve road speed into the next personality - no idle snap or shift replay.
      this.pendingPowertrainWarmStart = {
        speedKmh: this.speed * 3.6,
        throttle: this.state.throttle,
      };
      this.powertrainSim = null;
      this.powertrainSoundProfileId = null;
      try {
        this.engine?.setProfile(profile);
      } catch (error) {
        reportAudioError(error);
      }
      this.ruleLatched.clear();
      this.suggestedProfileId = null;
    }
    if (merged.environmentId !== prevEnv && merged.environmentId) {
      this.engine?.setEnvironment(merged.environmentId);
    }
    if (next.mix) this.engine?.setMix(next.mix);
    if (next.snippets) void this.engine?.setSnippets(next.snippets);
    if (next.cabinEq) this.engine?.setCabinEq(next.cabinEq);
    if (next.shiftFeel) {
      this.engine?.setShiftIntensity(merged.shiftFeel.shiftIntensity ?? 0.72);
    }
    if (next.dynamicDrive !== undefined || next.virtualTransmission !== undefined) {
      const profile = getProfile(this.config.profileId);
      this.syncEngineDriveTier(profile);
      // Rebuild the simulator so the rev-match tier matches the new flags.
      this.powertrainSim = null;
      this.powertrainSoundProfileId = null;
    }
    if (next.shiftMapPreset !== undefined && this.powertrainSim) {
      this.powertrainSim.setShiftMapPreset(merged.shiftMapPreset ?? "legacy");
    }
    if (next.teslaFleetTelemetry !== undefined) {
      this.syncVehicleTelemetryProvider();
    }
    this.bindMediaSession();
    this.emit();
  }

  setRulesHeld(held: boolean) {
    this.rulesHeld = held;
    if (!held) this.suggestedProfileId = null;
    this.emit();
  }

  acceptSuggestion() {
    if (this.catalogPreview || !this.suggestedProfileId) return;
    this.applyProfile(this.suggestedProfileId);
    this.suggestedProfileId = null;
    this.emit();
  }

  dismissSuggestion() {
    this.suggestedProfileId = null;
    this.emit();
  }

  private applyProfile(profileId: string) {
    const nextId = resolveVisibleProfileId(profileId, Boolean(this.config.isAdmin));
    if (nextId === this.config.profileId) return;
    this.config.profileId = nextId;
    this.powertrainSim = null;
    this.powertrainSoundProfileId = null;
    try {
      this.engine?.setProfile(getProfile(nextId));
    } catch (error) {
      reportAudioError(error);
    }
    this.ruleLatched.clear();
    this.bindMediaSession();
  }

  /** Paddle up/down while Dynamic Drive / virtual transmission is active. */
  private smilesHint = { raceMode: false, redlineRpm: 0 };
  private liveSmiles = newLiveSmiles();
  private liveSmilesPrevKmh = 0;
  private liveSmilesInLaunch = false;

  private noteLiveSmiles(next: DriveState, dt: number) {
    const ms = Math.min(0.5, Math.max(0, dt)) * 1000;
    const kmh = next.speed * 3.6;
    const m = this.liveSmiles;
    if (kmh > 4) m.movingMs += ms;
    if (next.acceleration > 2.2) m.hardMs += ms;
    if (!this.liveSmilesInLaunch && this.liveSmilesPrevKmh < 25 && next.acceleration > 2.5) {
      m.launches += 1;
      this.liveSmilesInLaunch = true;
    } else if (this.liveSmilesInLaunch && next.acceleration < 1) {
      this.liveSmilesInLaunch = false;
    }
    this.liveSmilesPrevKmh = kmh;
    const rl = this.smilesHint.redlineRpm;
    const frac = rl > 0 ? (next.powertrain?.rpm ?? next.rpm) / rl : 0;
    if (frac >= 0.85) m.nearRedlineMs += ms;
    if (frac > m.peakRpmFrac) m.peakRpmFrac = Math.min(1.5, frac);
    if (this.smilesHint.raceMode) m.raceModeMs += ms;
  }

  /** Persist the running drive locally (tab hidden/closed without STOP). */
  private persistPendingDrive() {
    if (this.kind !== "drive" || this.status !== "running") return;
    try {
      const trace = this.recorder.snapshot();
      if (!trace) return;
      const journey = { ...summariseJourneyFromTrace(trace), smiles: { ...this.liveSmiles } };
      localStorage.setItem(PENDING_DRIVE_KEY, JSON.stringify(journey));
    } catch {
      /* storage full / unavailable */
    }
  }
  /** UI hint for Smiles per Mile recording (Race dash active, redline). No audio effect. */
  setSmilesHint(hint: { raceMode: boolean; redlineRpm: number }) {
    this.smilesHint = hint;
  }

  requestManualShift(direction: "up" | "down"): boolean {
    if (!this.powertrainSim) return false;
    const ok = this.powertrainSim.requestManualShift(direction);
    if (ok) this.emit();
    return ok;
  }

  setCockpit(on: boolean) {
    this.cockpit = on;
    // Wake lock follows live Drive, not only Cockpit. Cockpit still opts into
    // denser UI; wake is requested whenever Drive is running.
    if (this.kind === "drive" && (this.status === "running" || this.status === "suspended")) {
      void this.requestWake();
    } else if (!on) {
      void this.releaseWake();
    }
    this.emit();
  }

  setDemo(next: Partial<DemoControls>) {
    const merged = { ...DEMO_DEFAULTS, ...this.demo, ...next };
    const sel = merged.selector;
    merged.selector = sel === "P" || sel === "R" || sel === "N" || sel === "D" ? sel : "D";
    this.demo = merged;
    this.emit();
  }

  setAuditionKmh(kmh: number) {
    this.auditionKmh = Math.max(0, Math.min(180, kmh));
    this.auditionDriveOverride = null;
    this.emit();
  }

  /** Scripted DriveState while auditioning (Symphony demo). Cleared on stop. */
  setAuditionDriveOverride(state: DriveState | null) {
    this.auditionDriveOverride = state;
  }

  async startDrive(opts?: { demoMotion?: boolean }) {
    const playAudio = shouldPlayLiveAudio(this.config.driveOutputMode);
    try {
      await this.begin("drive", { audio: playAudio });
    } catch {
      this.emit();
      return;
    }
    try {
      this.driveStartedAt = Date.now();
      this.playlistTripStartedAt = Date.now();
      this.playlistSegmentIndex = 0;
      this.classifier.reset();
      this.rulesHeld = false;
      this.suggestedProfileId = null;
      this.ruleLatched.clear();
      this.baseMix = normalizeMix(this.config.mix ?? DEFAULT_LAYER_MIX);
      this.recorder.start(this.config.profileId);
      this.liveSmiles = newLiveSmiles();
      this.liveSmilesPrevKmh = 0;
      this.liveSmilesInLaunch = false;
      this.capturePausedByBrowser = false;
      this.suggestFinishJourney = false;
      this.recordingDistanceM = 0;
      this.lastJourneyTraceId = null;
      this.journeyRecovered = false;
      this.journeySampler = null;
      const journeyId = `jt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const nativeOwnsTrace =
        shouldCaptureTrace(this.config.driveOutputMode) &&
        this.motionCaptureProvider.ownsJourneyPersistence;
      if (shouldCaptureTrace(this.config.driveOutputMode) && !nativeOwnsTrace) {
        this.journeySampler = new AdaptiveTraceSampler({
          journeyId,
          startedAt: this.driveStartedAt,
          outputMode: this.config.driveOutputMode,
          captureProfileId: this.config.profileId,
          onChunk: (chunkIndex, samples, extras) => {
            void getJourneyRepository()
              .appendChunk({
                journeyId,
                chunkIndex,
                samples,
                events: extras.events,
                gaps: extras.gaps,
                writtenAt: Date.now(),
              })
              .catch(() => undefined);
          },
        });
        void getJourneyRepository()
          .createJourney({
            version: 1,
            journeyId,
            startedAt: this.driveStartedAt,
            endedAt: null,
            durationMs: 0,
            outputMode: this.config.driveOutputMode,
            captureProfileId: this.config.profileId,
            status: "recording",
            samples: [],
            semanticEvents: [],
            gaps: [],
            summary: {
              sampleCount: 0,
              durationMs: 0,
              distanceM: 0,
              meanSpeedKmh: 0,
              maxSpeedKmh: 0,
              movingShare: 0,
              gapCount: 0,
              gapMs: 0,
              primarySource: "none",
              endedUnexpectedly: false,
              browserPaused: false,
            },
          })
          .catch(() => undefined);
      }
      resetSensorFusion(this.sensorFusion);
      this.pipeline.reset();
      cancelPhoneRelayGrace(this.relayGrace);
      if (this.debugDriveDiagnostics) this.diagnosticsRecorder.clear();
      this.sensorFusion.options.sensitivity = this.config.motionSensitivity;
      this.sensorFusion.options.noiseFloor = this.config.motionNoiseFloor;
      if (!opts?.demoMotion) {
        await this.motionCaptureProvider.start(
          {
            journeyId,
            startedAt: this.driveStartedAt,
            outputMode: this.config.driveOutputMode,
            captureProfileId: this.config.profileId,
            quality: this.config.captureQuality,
            persistJourney: shouldCaptureTrace(this.config.driveOutputMode),
          },
          (sample, receivedAt) => {
            this.gpsAt = receivedAt;
            if (typeof sample.accelerationLongitudinal === "number") this.hasImu = true;
            pushMotionSample(this.sensorFusion, sample, receivedAt);
          },
        );
        this.nativeCapture = await this.motionCaptureProvider.getStatus();
      }
      this.syncVehicleTelemetryProvider();
      this.simulatedDrive = opts?.demoMotion === true;
      this.status = "running";
      this.kind = "drive";
      this.lastTick = performance.now();
      this.loop();
      this.bindMediaSession();
      this.attachIdle();
      void this.requestWake();
      this.emit();
    } catch {
      this.status = "error";
      this.error = "Location unavailable";
      this.kind = "idle";
      this.emit();
    }
  }

  async startDemo(initialDemo?: Partial<DemoControls>) {
    try {
      await this.begin("demo");
      this.demo = { ...DEMO_DEFAULTS, ...(initialDemo ?? {}) };
      this.speed = 0;
      this.status = "running";
      this.kind = "demo";
      this.lastTick = performance.now();
      this.loop();
      this.emit();
    } catch {
      this.emit();
    }
  }

  async startAudition() {
    try {
      await this.begin("audition");
      this.status = "running";
      this.kind = "audition";
      this.lastTick = performance.now();
      this.loop();
      this.emit();
    } catch {
      this.emit();
    }
  }

  /**
   * Listen / Preview from Sounds: switch in place when audio is already live.
   * Recreating the AudioContext mid-play (especially in-car browsers) is a
   * common crash path; keep the running engine and only crossfade profiles.
   */
  async listenProfile(profileId: string, kmh = 60) {
    this.stopCatalogPreview();
    this.syncConfig({ profileId });
    this.setAuditionKmh(kmh);
    if (
      this.engine &&
      (this.status === "running" || this.status === "starting" || this.status === "suspended")
    ) {
      this.emit();
      return;
    }
    await this.startAudition();
  }

  /** A locked catalog preview is never a Drive selection or durable setting.
   * Only a parked, idle session may reserve a bounded audition. The caller
   * checks feature access and visibility; this method also enforces a hard cap.
   */
  async previewCatalogProfile(
    profileId: string,
    limitSeconds: number,
    tuning: ProfileTuning,
    profileGain: number,
    kmh = 60,
  ) {
    if (
      this.beginning > 0 ||
      !Number.isFinite(limitSeconds) ||
      limitSeconds <= 0 ||
      !allProfiles().some((p) => p.id === profileId) ||
      resolveVisibleProfileId(profileId, this.config.isAdmin) !== profileId ||
      (typeof document !== "undefined" && document.hidden)
    )
      return;
    if (this.catalogPreview && this.config.profileId === profileId) return; // no extension
    if (
      !this.catalogPreview &&
      this.status !== "idle" &&
      this.status !== "error" &&
      !(this.kind === "audition" && this.status === "running")
    )
      return;
    this.stopCatalogPreview();
    const generation = ++this.catalogRequestGeneration;
    this.primeAudioFromUserGesture();
    const context = this.gestureAudioContext;
    this.gestureAudioContext = null;
    if (this.kind === "audition" && this.status === "running") await this.stop();
    if (
      generation !== this.catalogRequestGeneration ||
      this.beginning > 0 ||
      (this.status !== "idle" && this.status !== "error") ||
      (typeof document !== "undefined" && document.hidden)
    ) {
      void context?.close().catch(() => undefined);
      return;
    }
    const duration = Math.min(LOCKED_PROFILE_PREVIEW_SECONDS, limitSeconds) * 1000;
    const base = this.config;
    const lease = {
      base,
      context,
      timer: setTimeout(() => this.stopCatalogPreview(), duration),
      work: Promise.resolve(),
    };
    this.catalogPreview = lease;
    this.config = { ...base, profileId, profileGain, tuning, activeProfileRules: [] };
    this.auditionKmh = Math.max(0, Math.min(180, kmh));
    this.auditionDriveOverride = null;
    this.state = IDLE_STATE;
    this.motion = IDLE_MOTION;
    this.speed = 0;
    this.powertrainSim = null;
    this.powertrainSoundProfileId = null;
    this.error = null;
    this.status = "starting";
    this.kind = "audition";
    this.emit();
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this.catalogPreviewVisibility);
      window.addEventListener("pagehide", this.stopCatalogPreview);
    }
    const previousTeardown = this.audioTeardown;
    lease.work = (async () => {
      let engine: SoundEngine | null = null;
      try {
        await previousTeardown;
        if (this.catalogPreview !== lease) return;
        const Engine = await loadSoundEngine();
        if (this.catalogPreview !== lease) return;
        const profile = getProfile(profileId);
        engine = new Engine();
        await engine.start(profile, {
          environmentId: this.config.environmentId,
          mix: this.config.mix,
          snippets: this.config.snippets,
          ...(context ? { context } : {}),
        });
        if (this.catalogPreview !== lease) {
          await engine.stop().catch(() => undefined);
          return;
        }
        engine.setCabinEq(this.config.cabinEq);
        engine.setIntensityCeiling(intensityCeiling(profile));
        engine.setProfileGain(this.config.profileGain);
        engine.setOutputBoostDb(this.config.outputBoostDb);
        engine.setRoadCabinPrefs(this.roadCabinPrefs());
        engine.setCharacterFeel(this.config.bodyCharacter, this.config.mechanicalCharacter);
        engine.setVolume(this.config.volume);
        engine.setDynamicDriveEnabled(this.powertrainSimActive(profile));
        engine.setAdvancedTransientsEnabled(this.dynamicDriveExtrasActive());
        engine.setShiftIntensity(this.config.shiftFeel.shiftIntensity ?? 0.72);
        this.engine = engine;
        this.status = "running";
        this.lastTick = performance.now();
        this.loop();
        this.emit();
      } catch (error) {
        if (engine) await engine.stop().catch(() => undefined);
        if (this.catalogPreview !== lease) return;
        reportAudioError(error);
        this.stopCatalogPreview();
        this.status = "error";
        this.error = "Audio unavailable";
        this.emit();
      }
    })();
    await lease.work;
  }

  private catalogPreviewVisibility = () => {
    if (document.hidden) this.stopCatalogPreview();
  };

  /** Synchronously release the selection before any other session begins. */
  stopCatalogPreview = () => {
    this.catalogRequestGeneration += 1;
    const lease = this.catalogPreview;
    if (!lease) return;
    this.catalogPreview = null;
    clearTimeout(lease.timer);
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.catalogPreviewVisibility);
      window.removeEventListener("pagehide", this.stopCatalogPreview);
    }
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    this.raf = null;
    const engine = this.engine;
    this.engine = null;
    // A canceled start owns its own context; close it even if engine.start
    // hasn't finished loading yet. Running previews use the usual fade.
    if (!engine) void lease.context?.close().catch(() => undefined);
    this.audioTeardown = Promise.all([
      this.audioTeardown,
      lease.work,
      engine?.stop().catch(() => undefined),
    ]).then(() => undefined);
    this.config = lease.base;
    this.config.profileId = resolveVisibleProfileId(this.config.profileId, this.config.isAdmin);
    this.baseMix = normalizeMix(this.config.mix);
    this.kind = "idle";
    this.status = "idle";
    this.state = IDLE_STATE;
    this.motion = IDLE_MOTION;
    this.speed = 0;
    this.auditionDriveOverride = null;
    this.powertrainSim = null;
    this.powertrainSoundProfileId = null;
    this.pendingPowertrainWarmStart = null;
    this.perf = IDLE_PERF;
    this.emit();
  };

  isCatalogPreviewActive() {
    return this.catalogPreview !== null;
  }

  async startReplay(trace: DriveTrace) {
    try {
      await this.begin("replay");
      this.replay = trace;
      this.replayIndex = 0;
      this.journeyReplay = null;
      this.journeyTrace = null;
      this.journeyReplayPaused = false;
      this.status = "running";
      this.kind = "replay";
      this.lastTick = performance.now();
      this.loop();
      this.emit();
    } catch {
      this.emit();
    }
  }

  /**
   * Replay a JourneyTrace through SoundEngine with optional Engine/Symphony/World/Fusion profile.
   */
  async startJourneyReplay(
    trace: JourneyTraceV1,
    source: JourneyReplaySource,
    opts?: { profileId?: string; seed?: number },
  ) {
    this.stopCatalogPreview();
    const profileId = opts?.profileId ?? source.profileId ?? this.config.profileId;
    this.syncConfig({ profileId });
    try {
      await this.begin("replay", {
        audio: true,
        ...(opts?.seed !== undefined ? { seed: opts.seed } : {}),
      });
      this.replay = null;
      this.replayIndex = 0;
      this.journeyTrace = trace;
      this.journeyReplay = source;
      this.journeyReplayPaused = false;
      this.journeyAbProfileB = null;
      this.journeyAbSourceB = null;
      this.status = "running";
      this.kind = "replay";
      this.lastTick = performance.now();
      this.loop();
      this.emit();
    } catch {
      this.emit();
    }
  }

  /** Switch experience mid-replay; preserves playhead. Tears down prior audio nodes. */
  async switchJourneyInterpretation(profileId: string, seed?: number) {
    if (!this.journeyReplay || !this.journeyTrace) return;
    const ms = this.journeyReplay.getPlayheadMs();
    const wasPaused = this.journeyReplayPaused;
    this.syncConfig({ profileId });
    this.journeyReplay.setInterpretation(profileId);
    this.journeyReplay.seekTo(ms);
    // Rebuild SoundEngine so nodes don't leak across interpretations
    await this.begin("replay", {
      audio: true,
      ...(seed !== undefined ? { seed } : {}),
    });
    this.kind = "replay";
    this.status = wasPaused ? "suspended" : "running";
    this.journeyReplayPaused = wasPaused;
    this.ab = null;
    this.journeyAbSourceB = null;
    this.journeyAbProfileB = null;
    if (!wasPaused) {
      this.lastTick = performance.now();
      if (this.raf === null) this.loop();
    }
    this.emit();
  }

  pauseJourneyReplay() {
    if ((this.kind !== "replay" && this.kind !== "ab") || !this.journeyReplay) return;
    this.journeyReplayPaused = true;
    void Promise.all([this.engine?.fadeAndSuspend(), this.engineB?.fadeAndSuspend()]);
    this.status = "suspended";
    this.emit();
  }

  resumeJourneyReplay() {
    if ((this.kind !== "replay" && this.kind !== "ab") || !this.journeyReplay) return;
    this.journeyReplayPaused = false;
    void Promise.all([this.engine?.resumeFromIdle(), this.engineB?.resumeFromIdle()]);
    this.status = "running";
    if (this.raf === null) {
      this.lastTick = performance.now();
      this.loop();
    }
    this.emit();
  }

  seekJourneyReplay(ms: number) {
    this.journeyReplay?.seekTo(ms);
    this.journeyAbSourceB?.seekTo(ms);
    this.emit();
  }

  restartJourneyReplay() {
    this.journeyReplay?.reset();
    this.journeyAbSourceB?.reset();
    this.journeyReplayPaused = false;
    if (this.status === "suspended") void this.resumeJourneyReplay();
    this.emit();
  }

  setJourneyReplayRate(rate: number) {
    if (!this.journeyReplay) return;
    const r = Math.max(0.25, Math.min(4, rate));
    this.journeyReplay.rate = r;
    if (this.journeyAbSourceB) this.journeyAbSourceB.rate = r;
    this.emit();
  }

  getJourneyReplayPlayheadMs() {
    return this.journeyReplay?.getPlayheadMs() ?? 0;
  }

  /**
   * DEV: A/B same journey - two personalities, flip with flipAb().
   */
  async startJourneyAb(
    trace: JourneyTraceV1,
    sourceA: JourneyReplaySource,
    sourceB: JourneyReplaySource,
    profileA: string,
    profileB: string,
    seed?: number,
  ) {
    this.stopCatalogPreview();
    this.syncConfig({ profileId: profileA });
    try {
      this.ab = { a: profileA, b: profileB, active: "a" };
      await this.begin("ab", {
        audio: true,
        ...(seed !== undefined ? { seed } : {}),
      });
      const Engine = await loadSoundEngine();
      this.engineB = new Engine();
      await this.engineB.start(getProfile(profileB), {
        environmentId: this.config.environmentId,
        mix: this.config.mix,
        ...(seed !== undefined ? { seed } : {}),
      });
      this.engineB.setVolume(0);
      this.engineB.setRoadCabinPrefs(this.roadCabinPrefs());
      this.journeyTrace = trace;
      this.journeyReplay = sourceA;
      this.journeyAbSourceB = sourceB;
      this.journeyAbProfileB = profileB;
      this.journeyReplayPaused = false;
      this.replay = null;
      this.status = "running";
      this.kind = "ab";
      this.lastTick = performance.now();
      this.loop();
      this.emit();
    } catch (error) {
      reportAudioError(error);
      this.status = "error";
      this.error = "Audio unavailable";
      this.kind = "idle";
      this.emit();
    }
  }

  async startAb(a: string, b: string) {
    this.stopCatalogPreview();
    try {
      this.ab = { a, b, active: "a" };
      this.config.profileId = a;
      await this.begin("ab");
      const Engine = await loadSoundEngine();
      this.engineB = new Engine();
      await this.engineB.start(getProfile(b), {
        environmentId: this.config.environmentId,
        mix: this.config.mix,
      });
      this.engineB.setVolume(0);
      this.engineB.setRoadCabinPrefs(this.roadCabinPrefs());
      this.status = "running";
      this.kind = "ab";
      this.lastTick = performance.now();
      this.loop();
      this.emit();
    } catch (error) {
      if (this.status !== "error") {
        reportAudioError(error);
        trackEvent("audio_error", { kind: "ab" });
        this.status = "error";
        this.error = "Audio unavailable";
        this.kind = "idle";
      }
      this.emit();
    }
  }

  flipAb() {
    if (!this.ab || !this.engine || !this.engineB) return;
    this.ab = { ...this.ab, active: this.ab.active === "a" ? "b" : "a" };
    const peakA = this.engine.getMeter()?.rms ?? 0.1;
    const peakB = this.engineB.getMeter()?.rms ?? 0.1;
    const match = Math.min(2, (peakA + 0.04) / (peakB + 0.04));
    if (this.ab.active === "a") {
      this.engine.setVolume(this.config.volume);
      this.engine.setProfileGain(this.config.profileGain);
      this.engineB.setVolume(0);
    } else {
      this.engine.setVolume(0);
      this.engineB.setVolume(this.config.volume);
      this.engineB.setProfileGain(this.config.profileGain * Math.min(2, match));
    }
    this.emit();
  }

  getSymphonyDiagnostics() {
    return this.engine?.getSymphonyDiagnostics() ?? null;
  }

  getSymphonyEnergy() {
    return this.engine?.getSymphonyEnergy() ?? null;
  }

  getFusionDiagnostics() {
    return this.engine?.getFusionDiagnostics() ?? null;
  }

  setFusionMix(mix: number) {
    this.engine?.setFusionMix(mix);
  }

  setFusionHarmonicResonance(depth: number) {
    this.engine?.setFusionHarmonicResonance(depth);
  }

  getWorldDiagnostics() {
    return this.engine?.getWorldDiagnostics() ?? null;
  }

  getLastJourney(): JourneySummary | null {
    return this.lastJourney;
  }

  async stop() {
    if (this.catalogPreview) {
      this.stopCatalogPreview();
      await this.audioTeardown;
      return;
    }
    try {
      localStorage.removeItem(PENDING_DRIVE_KEY);
    } catch {
      /* ignore */
    }
    let nativeTrace: JourneyTraceV1 | null = null;
    try {
      nativeTrace = await this.motionCaptureProvider.stop();
    } catch {
      // A persisted partial trace will be recovered by syncNativeJourneys().
    }
    this.detachIdle();
    this.stopHiddenTicker();
    void this.releaseWake();
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    this.raf = null;
    const trace = this.kind === "drive" ? this.recorder.snapshot() : null;
    if (trace) {
      this.lastTraceId = trace.id;
      this.lastAggregates = trace.aggregates;
      void saveTrace(trace);
      try {
        const journey = { ...summariseJourneyFromTrace(trace), smiles: { ...this.liveSmiles } };
        this.lastJourneyId = journey.id;
        this.lastJourney = journey;
        void saveJourney(journey).catch(() => undefined);
      } catch {
        this.lastJourneyId = null;
        this.lastJourney = null;
      }
    }
    if (this.kind === "drive" && this.journeySampler) {
      try {
        const jt = this.journeySampler.finalize();
        this.lastJourneyTraceId = jt.journeyId;
        this.recordingDistanceM = jt.summary.distanceM;
        // Awaited: the result screen reads this trace right after stop() resolves.
        await getJourneyRepository()
          .finalizeJourney(jt)
          .catch(() => undefined);
      } catch {
        this.lastJourneyTraceId = null;
      }
    }
    if (nativeTrace) {
      try {
        await getJourneyRepository().finalizeJourney(nativeTrace);
        await this.motionCaptureProvider.acknowledgeJourneys([nativeTrace.journeyId]);
        this.lastJourneyTraceId = nativeTrace.journeyId;
        this.recordingDistanceM = nativeTrace.summary.distanceM;
      } catch {
        this.lastJourneyTraceId = null;
      }
    }
    this.journeySampler = null;
    this.capturePausedByBrowser = false;
    this.nativeCapture = {
      ...IDLE_CAPTURE_STATUS,
      backgroundCapable: this.motionCaptureProvider.ownsJourneyPersistence,
    };
    this.suggestFinishJourney = false;
    const stoppingEngine = this.engine;
    const stoppingEngineB = this.engineB;
    this.engine = null;
    this.engineB = null;
    if (stoppingEngine || stoppingEngineB) {
      this.audioTeardown = this.audioTeardown.then(async () => {
        await Promise.all([
          stoppingEngine?.stop().catch(() => undefined),
          stoppingEngineB?.stop().catch(() => undefined),
        ]);
      });
    }
    this.kind = "idle";
    this.status = "idle";
    this.state = IDLE_STATE;
    this.motion = IDLE_MOTION;
    this.speed = 0;
    this.hasImu = false;
    this.auditionDriveOverride = null;
    this.ab = null;
    this.replay = null;
    this.journeyReplay = null;
    this.journeyTrace = null;
    this.journeyReplayPaused = false;
    this.journeyAbSourceB = null;
    this.journeyAbProfileB = null;
    this.ducking = false;
    this.underruns = 0;
    this.lastAudioTime = 0;
    this.perf = IDLE_PERF;
    this.rulesHeld = false;
    this.suggestedProfileId = null;
    this.playlistTripStartedAt = 0;
    this.playlistSegmentIndex = 0;
    this.ruleLatched.clear();
    this.classifier.reset();
    this.context = "city";
    resetSensorFusion(this.sensorFusion);
    this.pipeline.reset();
    cancelPhoneRelayGrace(this.relayGrace);
    this.releaseVehicleTelemetryProvider();
    this.lastVehicleMotion = vehicleMotionFromDrive({
      speedMps: 0,
      accelerationMps2: 0,
      timestamp: 0,
    });
    if (typeof navigator !== "undefined" && navigator.mediaSession) {
      navigator.mediaSession.playbackState = "none";
    }
    this.emit();
  }

  async syncNativeJourneys() {
    if (!this.motionCaptureProvider.ownsJourneyPersistence) return;
    try {
      this.nativeCapture = await this.motionCaptureProvider.getStatus();
      const result = await importNativeJourneys(this.motionCaptureProvider);
      const newest = result.importedIds.at(-1);
      if (newest) this.lastJourneyTraceId = newest;
      this.journeyRecovered = result.recoveredIds.length > 0;
      this.emit();
    } catch {
      // Native bridge can be unavailable during a transient WebView resume.
    }
  }

  /** User dismissed "Still driving?" and continues capture. */
  continueCapture() {
    this.suggestFinishJourney = false;
    this.journeySampler?.clearStationarySuggestion();
    this.emit();
  }

  private async begin(kind: SessionKind, opts: { audio?: boolean; seed?: number } = {}) {
    this.beginning += 1;
    try {
      this.stopCatalogPreview();
      await this.stopSoft();
      this.error = null;
      this.status = "starting";
      this.kind = kind;
      this.underruns = 0;
      this.lastAudioTime = 0;
      this.emit();
      const wantAudio = opts.audio !== false;
      if (!wantAudio) {
        // Silent Capture: motion only - no AudioContext / SoundEngine.
        this.engine = null;
        return;
      }
      try {
        const profile = getProfile(this.config.profileId);
        const Engine = await loadSoundEngine();
        const engine = new Engine();
        const primedContext = this.gestureAudioContext;
        this.gestureAudioContext = null;
        await engine.start(profile, {
          environmentId: this.config.environmentId,
          mix: this.config.mix,
          snippets: this.config.snippets,
          ...(opts.seed !== undefined ? { seed: opts.seed } : {}),
          ...(primedContext ? { context: primedContext } : {}),
        });
        engine.setCabinEq(this.config.cabinEq);
        engine.setIntensityCeiling(intensityCeiling(profile));
        engine.setProfileGain(this.config.profileGain);
        engine.setOutputBoostDb(this.config.outputBoostDb);
        engine.setRoadCabinPrefs(this.roadCabinPrefs());
        engine.setCharacterFeel(this.config.bodyCharacter, this.config.mechanicalCharacter);
        engine.setVolume(this.config.volume);
        engine.setDynamicDriveEnabled(this.powertrainSimActive(profile));
        engine.setAdvancedTransientsEnabled(this.dynamicDriveExtrasActive());
        engine.setShiftIntensity(this.config.shiftFeel.shiftIntensity ?? 0.72);
        this.engine = engine;
      } catch (error) {
        reportAudioError(error);
        trackEvent("audio_error", { kind });
        this.status = "error";
        this.error = "Audio unavailable";
        this.kind = "idle";
        throw error;
      }
    } finally {
      this.beginning -= 1;
    }
  }

  /** Tear down audio; await close so the next begin() does not stack contexts. */
  private async stopSoft() {
    await this.audioTeardown;
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    this.raf = null;
    try {
      const nativeTrace = await this.motionCaptureProvider.stop();
      if (nativeTrace) {
        await getJourneyRepository().finalizeJourney(nativeTrace);
        await this.motionCaptureProvider.acknowledgeJourneys([nativeTrace.journeyId]);
      }
    } catch {
      this.motionCaptureProvider.dispose();
    }
    this.releaseVehicleTelemetryProvider();
    const eng = this.engine;
    const engB = this.engineB;
    this.engine = null;
    this.engineB = null;
    this.powertrainSim = null;
    this.powertrainSoundProfileId = null;
    const stops: Promise<void>[] = [];
    if (eng) stops.push(eng.stop().catch(() => undefined));
    if (engB) stops.push(engB.stop().catch(() => undefined));
    if (stops.length) await Promise.all(stops);
  }

  private loop = () => {
    const now = performance.now();
    const dt = Math.min(0.5, Math.max(0.001, (now - this.lastTick) / 1000));
    this.lastTick = now;
    const profile = getProfile(this.config.profileId);

    if ((this.kind === "replay" || this.kind === "ab") && this.journeyReplay) {
      if (this.journeyReplayPaused || this.status === "suspended") {
        this.raf = requestAnimationFrame(this.loop);
        return;
      }
      const sample = this.journeyReplay.next(dt);
      if (!sample) {
        this.stop();
        return;
      }
      this.noteMotion(sample, dt);
      this.tickAudio(sample, dt);
      if (this.kind === "ab" && this.journeyAbSourceB && this.engineB) {
        const b = this.journeyAbSourceB.next(dt);
        if (b) this.engineB.update(b);
      }
    } else if (this.kind === "replay" && this.replay) {
      this.replayIndex += 1;
      const sample = this.replay.samples[this.replayIndex];
      if (!sample) {
        this.stop();
        return;
      }
      this.noteMotion(sample, dt);
      this.tickAudio(sample, dt);
    } else {
      let acceleration = 0;
      let driveVehicleMotion = this.lastVehicleMotion;
      if (this.kind === "drive") {
        const vehicleMotion = tickSensorFusion(this.sensorFusion, { now, dt });
        this.pipeline.noteFusion(now);
        this.lastVehicleMotion = vehicleMotion;
        driveVehicleMotion = vehicleMotion;
        this.speed = vehicleMotion.speedKmh / 3.6;
        acceleration = vehicleMotion.accelerationMs2;
        this.tickAutoRules();
        this.tickPlaylistSegments();
      } else if (this.kind === "demo") {
        const demoTick = tickDemoSpeed(this.speed, dt, this.demo);
        this.speed = demoTick.speedMs;
        acceleration = demoTick.accelerationMs2;
      } else if (this.kind === "audition" || this.kind === "ab") {
        if (this.kind === "audition" && this.auditionDriveOverride) {
          const o = this.auditionDriveOverride;
          this.speed = o.speed;
          acceleration = o.acceleration;
        } else {
          const target = this.auditionKmh / 3.6;
          const rate = target > this.speed ? 2.6 : 3.4;
          const delta = target - this.speed;
          const step = Math.sign(delta) * Math.min(Math.abs(delta), rate * dt);
          const prev = this.speed;
          this.speed = Math.max(0, prev + step);
          acceleration = (this.speed - prev) / dt;
        }
      }

      const next = this.computeNextDriveState({
        speed: this.speed,
        acceleration: Number.isFinite(acceleration) ? acceleration : 0,
        profile,
        dt,
        now,
        ...(this.kind === "drive" ? { vehicleMotion: driveVehicleMotion } : {}),
      });
      if (this.kind === "audition" && this.auditionDriveOverride) {
        const o = this.auditionDriveOverride;
        next.throttle = o.throttle;
        next.regen = o.regen;
        next.load = o.load;
        next.jerk = o.jerk;
        next.speedNormalized = o.speedNormalized;
        next.accelerationNormalized = o.accelerationNormalized;
        next.timestamp = now;
      }
      if (this.kind === "demo") {
        applyDemoDriveOverrides(next, {
          demo: this.demo,
          speedMs: this.speed,
          profile,
          dynamicDriveActive: this.powertrainSimActive(profile),
        });
      }
      this.context = this.classifier.push(next);
      if (this.kind === "drive" || this.kind === "demo" || this.kind === "audition") {
        this.applyProfileRules(next);
      }
      const audioState = this.applyMotionLatencyComp(next);
      this.noteMotion(next, dt);
      this.tickAudio(audioState, dt);
      if (this.kind === "drive") {
        this.recorder.push(next);
        this.noteLiveSmiles(next, dt);
      }
      if (this.kind === "drive" && this.journeySampler && this.hasLiveMotionWhileHidden()) {
        this.journeySampler.pushMotion(this.lastVehicleMotion, dt);
        const smRpm = next.powertrain?.rpm ?? next.rpm;
        this.journeySampler.noteSmiles(
          this.smilesHint.redlineRpm > 0 ? smRpm / this.smilesHint.redlineRpm : 0,
          this.smilesHint.raceMode,
          dt,
        );
        this.recordingDistanceM = this.journeySampler.getDistanceM();
        if (this.journeySampler.shouldSuggestFinish()) {
          this.suggestFinishJourney = true;
        }
      }
      if (
        this.kind === "drive" &&
        this.motionCaptureProvider.ownsJourneyPersistence &&
        now - this.captureStatusReadAt > 1000
      ) {
        this.captureStatusReadAt = now;
        void this.motionCaptureProvider.getStatus().then((status) => {
          this.nativeCapture = status;
          this.recordingDistanceM = status.distanceM;
        });
      }
      if (this.kind === "drive" && this.debugDriveDiagnostics) {
        this.recordDriveDiagnostics(next);
      }
    }

    if (now - this.lastUi > UI_MS) {
      this.lastUi = now;
      this.tryEmitUi();
    }
    this.raf = requestAnimationFrame(this.loop);
  };

  private tickAutoRules() {
    const mode = this.config.autoRulesMode;
    if (mode === "off" || this.rulesHeld) {
      this.suggestedProfileId = null;
      return;
    }
    const minutes = (Date.now() - this.driveStartedAt) / 60000;
    const nextId = matchRule(
      this.config.autoRules,
      this.speed * 3.6,
      new Date().getHours(),
      minutes,
      this.context,
    );
    if (!nextId || nextId === this.config.profileId) {
      if (mode === "suggest") this.suggestedProfileId = null;
      return;
    }
    if (mode === "auto") {
      this.applyProfile(nextId);
      this.suggestedProfileId = null;
    } else {
      this.suggestedProfileId = nextId;
    }
  }

  private tickPlaylistSegments() {
    if (this.rulesHeld) return;
    const list = this.config.playlists[0];
    const segments = list?.segments;
    if (!segments?.length || !this.playlistTripStartedAt) return;
    const elapsedMin = (Date.now() - this.playlistTripStartedAt) / 60000;
    let cursor = 0;
    let index = 0;
    for (let i = 0; i < segments.length; i += 1) {
      cursor += segments[i]!.minutes;
      if (elapsedMin < cursor) {
        index = i;
        break;
      }
      index = i;
    }
    if (index === this.playlistSegmentIndex) return;
    this.playlistSegmentIndex = index;
    const nextId = segments[index]?.profileId;
    if (nextId) this.applyProfile(nextId);
  }

  private applyProfileRules(state: DriveState) {
    const fromCustom = this.config.activeProfileRules;
    const fromBuiltIn = this.config.profileRules[this.config.profileId] ?? [];
    const rules = fromCustom.length ? fromCustom : fromBuiltIn;
    if (!rules.length) return;
    const result = evaluateProfileRules({
      rules,
      kmh: state.speed * 3.6,
      throttle: state.throttle,
      regen: state.regen,
      context: this.context,
      mix: this.baseMix,
      latched: this.ruleLatched,
    });
    this.ruleLatched = result.latched;
    this.engine?.setMix(result.mix);
    if (result.environmentId) this.engine?.setEnvironment(result.environmentId);
    result.snippetIds.forEach((id) => this.engine?.fireSnippetById(id));
  }

  private computeNextDriveState(input: {
    speed: number;
    acceleration: number;
    profile: ReturnType<typeof getProfile>;
    dt: number;
    now: number;
    vehicleMotion?: VehicleMotionState;
  }): DriveState {
    const { speed, acceleration, profile, dt, now, vehicleMotion } = input;

    if (this.powertrainSimActive(profile)) {
      const preset = this.config.shiftMapPreset ?? "legacy";
      if (!this.powertrainSim || this.powertrainSoundProfileId !== profile.id) {
        this.powertrainSim = new PowertrainSimulator({
          profile: this.powertrainProfileForSession(profile),
          shiftMapPreset: preset,
        });
        this.powertrainSoundProfileId = profile.id;
        const warm = this.pendingPowertrainWarmStart;
        if (warm) {
          this.powertrainSim.warmStartAtSpeed(warm.speedKmh, warm.throttle);
          this.pendingPowertrainWarmStart = null;
        }
      } else if (this.powertrainSim.getShiftMapPreset() !== preset) {
        this.powertrainSim.setShiftMapPreset(preset);
      }

      let directThrottle: number | undefined;
      let braking: number | undefined;
      if (this.kind === "demo") {
        const sel = this.demo.selector;
        const canRev = sel === "N" || sel === "D" || sel === "R";
        directThrottle = canRev ? Math.min(1, Math.max(0, this.demo.throttle)) : 0;
        braking = Math.min(1, Math.max(0, this.demo.regen));
        if (sel === "P" && speed > 0.2) braking = Math.max(braking, 0.85);
      } else if (this.kind === "audition" || this.kind === "ab") {
        directThrottle = Math.min(1, Math.max(0, acceleration / 2.6 + speed / 60));
      }

      const motion =
        vehicleMotion ??
        vehicleMotionFromDrive({
          speedMps: speed,
          accelerationMps2: acceleration,
          timestamp: now,
          throttle: directThrottle ?? this.state.throttle,
          regen: this.state.regen,
          source: this.kind === "demo" ? "simulator" : "phone",
        });

      const pt = this.powertrainSim.tick(motion, dt, {
        ...(directThrottle !== undefined ? { directThrottle } : {}),
        ...(braking !== undefined ? { braking } : {}),
      });
      this.pipeline.notePowertrain(performance.now());

      return driveStateFromPowertrain(pt, motion, this.state, this.config.tuning, dt);
    }

    return computeDriveState({
      speed,
      acceleration,
      previous: this.state,
      profile: withPersonalityTransmission(profile),
      dt,
      tuning: this.config.tuning,
      shiftFeel: this.config.shiftFeel,
    });
  }

  private tickAudio(state: DriveState, wallDt: number) {
    if (!this.engine) return;
    this.pipeline.noteAudio(performance.now());
    const started = performance.now();
    this.engine?.update(state);
    // Journey A/B advances B from its own replay source below. Feeding it A
    // here as well would schedule two contradictory frames per animation tick.
    if (!this.journeyAbSourceB) this.engineB?.update(state);
    const updateMs = performance.now() - started;
    const lat = this.engine?.getPerf() ?? { baseLatencyMs: 0, outputLatencyMs: 0, currentTime: 0 };
    if (this.lastAudioTime > 0 && lat.currentTime > 0) {
      const audioDt = lat.currentTime - this.lastAudioTime;
      const driftMs = (wallDt - audioDt) * 1000;
      if (this.status === "running" && audioDt >= 0 && audioDt < wallDt * 0.35 && wallDt > 0.018) {
        this.underruns += 1;
      }
      this.perf = {
        baseLatencyMs: lat.baseLatencyMs,
        outputLatencyMs: lat.outputLatencyMs,
        updateMs,
        loadPct: Math.min(100, (updateMs / (wallDt * 1000)) * 100),
        underruns: this.underruns,
        driftMs,
      };
    } else {
      this.perf = {
        baseLatencyMs: lat.baseLatencyMs,
        outputLatencyMs: lat.outputLatencyMs,
        updateMs,
        loadPct: Math.min(100, (updateMs / 16.67) * 100),
        underruns: this.underruns,
        driftMs: 0,
      };
    }
    if (lat.currentTime > 0) this.lastAudioTime = lat.currentTime;
  }

  private clearHideTimer() {
    if (this.hideTimer !== null) {
      clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
  }

  private attachIdle() {
    document.addEventListener("visibilitychange", this.onVisibility);
    window.addEventListener("pagehide", this.onPageHide);
    window.addEventListener("pageshow", this.onPageShow);
    this.engine?.onInterrupt(() => this.duck(true));
  }

  private detachIdle() {
    this.clearHideTimer();
    document.removeEventListener("visibilitychange", this.onVisibility);
    window.removeEventListener("pagehide", this.onPageHide);
    window.removeEventListener("pageshow", this.onPageShow);
  }

  /**
   * Hidden pages get no animation frames, so the capture loop would stop. Timers still fire
   * (throttled to about once a second) in many browsers, so keep sampling from a timer.
   */
  private hiddenTicker: ReturnType<typeof setInterval> | null = null;

  private startHiddenTicker() {
    if (this.hiddenTicker || this.kind !== "drive" || !this.journeySampler) return;
    this.hiddenTicker = setInterval(() => {
      if (this.kind !== "drive" || !this.journeySampler) {
        this.stopHiddenTicker();
        return;
      }
      // Only step when animation frames have actually stopped arriving
      if (performance.now() - this.lastTick < 900) return;
      if (this.raf !== null) cancelAnimationFrame(this.raf);
      this.raf = null;
      try {
        this.loop();
      } catch {
        /* keep ticking */
      }
    }, 1000);
  }

  private stopHiddenTicker() {
    if (this.hiddenTicker) clearInterval(this.hiddenTicker);
    this.hiddenTicker = null;
  }

  /** While hidden, only record when a sensor is still delivering (never invent motion). */
  private hasLiveMotionWhileHidden(): boolean {
    if (typeof document === "undefined" || !document.hidden) return true;
    const h = this.lastVehicleMotion?.sourceHealth;
    return Boolean(h && (h.phone || h.browser || h.vehicleTelemetry));
  }

  private onPageHide = () => {
    this.clearHideTimer();
    this.persistPendingDrive();
    this.journeySampler?.flushNow();
    if (this.kind === "drive" && this.journeySampler) {
      this.capturePausedByBrowser = true;
      this.journeySampler.markBrowserPaused("browser_suspend");
      this.emit();
    }
    void this.suspend();
  };

  private onPageShow = () => {
    this.clearHideTimer();
    if (this.kind === "drive" && this.journeySampler) {
      this.journeySampler.markBrowserResumed();
      // Keep flag true so UI can disclose the gap - do not clear silently.
    }
    void this.resume();
    if (this.kind === "drive") void this.requestWake();
    void this.syncNativeJourneys();
  };

  private onVisibility = () => {
    if (document.hidden) {
      this.persistPendingDrive();
      this.journeySampler?.flushNow();
      if (this.kind === "drive" && this.status === "running") {
        this.clearHideTimer();
        this.startHiddenTicker();
        this.hideTimer = setTimeout(() => {
          this.hideTimer = null;
          // No gap is marked here: if samples really stop, the sampler records the gap
          // with exact start/end times when they resume.
          if (document.hidden) void this.suspend();
        }, DRIVE_HIDE_GRACE_MS);
        return;
      }
      void this.suspend();
      return;
    }
    this.clearHideTimer();
    this.stopHiddenTicker();
    if (this.kind === "drive" && this.journeySampler && this.capturePausedByBrowser) {
      this.journeySampler.markBrowserResumed();
    }
    void this.resume();
    if (this.kind === "drive") void this.requestWake();
    void this.syncNativeJourneys();
  };

  async suspend() {
    if (this.status !== "running") return;
    if (!this.engine) {
      // Silent capture: mark gap but keep the rAF loop when possible.
      this.status = "suspended";
      this.emit();
      return;
    }
    await this.engine.fadeAndSuspend();
    this.status = "suspended";
    this.emit();
  }

  async resume() {
    if (this.status !== "suspended") return;
    if (!this.engine) {
      this.status = "running";
      if (this.raf === null && this.kind === "drive") {
        this.lastTick = performance.now();
        this.loop();
      }
      this.emit();
      return;
    }
    await this.engine.resumeFromIdle();
    this.status = "running";
    this.ducking = false;
    // Keep the rAF spine alive after long backgrounding.
    if (this.raf === null && (this.kind === "drive" || this.kind === "demo")) {
      this.lastTick = performance.now();
      this.loop();
    }
    this.emit();
  }

  duck(on: boolean) {
    this.ducking = on;
    this.engine?.setDuck(on ? 0.15 : 1);
    this.emit();
  }

  /** Fire a manual layer accent (e.g. submarine sonar ping). */
  triggerLayer(id: string) {
    this.engine?.triggerImprovedLayer(id);
  }

  /** Ingest Tesla Fleet Telemetry record (server bridge). No-op when flag off or no mappable fields. */
  ingestVehicleTelemetry(record: TeslaFleetTelemetryRecord) {
    if (!this.config.teslaFleetTelemetry) return;
    const tesla = getTeslaFleetTelemetryProvider();
    if (tesla) {
      tesla.ingest(record);
      return;
    }
    const sample = mapTeslaFleetSignalsToMotionSample(record);
    if (!sample) return;
    pushMotionSample(this.sensorFusion, sample, performance.now());
  }

  /** Ingest Fleet Telemetry forwarded over the Drive relay (display role). */
  ingestVehicleTelemetryRelay(message: RelayTelemetryMessage) {
    if (!this.config.teslaFleetTelemetry) return;
    this.pipeline.noteVehicleTelemetry(message, performance.now());
    this.ingestVehicleTelemetry(message.record);
  }

  getVehicleTelemetryStatus() {
    return this.vehicleTelemetryProvider?.getStatus() ?? null;
  }

  private syncVehicleTelemetryProvider() {
    this.releaseVehicleTelemetryProvider();
    const provider = createVehicleTelemetryProvider({
      enabled: this.config.teslaFleetTelemetry,
      kind: this.config.teslaFleetTelemetry ? "tesla-fleet" : "none",
    });
    this.vehicleTelemetryProvider = provider;
    this.vehicleTelemetryUnsub = provider.subscribe((sample) => {
      pushMotionSample(this.sensorFusion, sample, performance.now());
    });
    if (this.config.teslaFleetTelemetry) {
      void provider.connect().catch(() => undefined);
    }
  }

  private releaseVehicleTelemetryProvider() {
    this.vehicleTelemetryUnsub?.();
    this.vehicleTelemetryUnsub = null;
    void this.vehicleTelemetryProvider?.disconnect();
    this.vehicleTelemetryProvider = null;
  }

  /** Ingest phone relay motion with pipeline timestamps (no raw coordinates). */
  ingestPhoneRelayMotion(message: RelayMotionMessage) {
    const receivedAt = performance.now();
    if (this.sensorFusion.fallback.phoneSuspended) {
      markPhoneRelayRestored(this.sensorFusion, receivedAt);
      this.pipeline.noteReconnect();
    }
    this.pipeline.notePhoneRelay(message, receivedAt);
    pushMotionSample(this.sensorFusion, phoneRelayMotionSample(message.sample), receivedAt);
    this.fuseMotionOnIngest(receivedAt);
  }

  /** Fuse immediately when relay samples arrive - do not wait for the next animation frame. */
  private fuseMotionOnIngest(now: number) {
    if (this.kind !== "drive" || this.status !== "running") return;
    const dt = Math.min(
      0.12,
      Math.max(
        0.001,
        this.lastFusionIngestAt > 0 ? (now - this.lastFusionIngestAt) / 1000 : 1 / 60,
      ),
    );
    this.lastFusionIngestAt = now;
    const vehicleMotion = tickSensorFusion(this.sensorFusion, { now, dt });
    this.pipeline.noteFusion(now);
    this.lastVehicleMotion = vehicleMotion;
    this.speed = vehicleMotion.speedKmh / 3.6;
  }

  /** Phone relay peer dropped - wait for reconnect before suspending phone tier. */
  onPhoneRelayPeerLost() {
    schedulePhoneRelayGrace(this.relayGrace, () => {
      markPhoneRelayLost(this.sensorFusion);
      this.pipeline.noteReconnect();
    });
  }

  /** Phone relay peer returned within grace window. */
  onPhoneRelayPeerAvailable() {
    cancelPhoneRelayGrace(this.relayGrace);
    markPhoneRelayRestored(this.sensorFusion);
    this.pipeline.noteReconnect();
  }

  /** @deprecated Prefer onPhoneRelayPeerLost (grace). Immediate suspend for tests. */
  notifyPhoneRelayLost() {
    cancelPhoneRelayGrace(this.relayGrace);
    markPhoneRelayLost(this.sensorFusion);
  }

  notifyPhoneRelayAvailable() {
    this.onPhoneRelayPeerAvailable();
  }

  setDebugDriveDiagnostics(enabled: boolean) {
    this.debugDriveDiagnostics = enabled;
    if (!enabled) this.diagnosticsRecorder.clear();
  }

  getDebugDriveDiagnostics() {
    return this.debugDriveDiagnostics;
  }

  getDriveDiagnostics(): DriveDiagnosticsFrame {
    return this.collectDriveDiagnosticsFrame(this.state);
  }

  exportDriveDiagnosticsSession(): DiagnosticsSessionExport {
    return buildDiagnosticsSessionExport(
      this.diagnosticsRecorder.snapshot(),
      this.diagnosticsSessionMeta(),
    );
  }

  getDriveDiagnosticsSessionFrameCount(): number {
    return this.diagnosticsRecorder.snapshot().length;
  }

  clearDriveDiagnosticsSession() {
    this.diagnosticsRecorder.clear();
  }

  private diagnosticsSessionMeta(): DiagnosticsSessionMeta {
    const profile = getProfile(this.config.profileId);
    const synthesisMode = this.engine?.getActiveBackend() ?? "stopped";
    return {
      profileId: this.config.profileId,
      profileName: profile.name,
      dynamicDrive: this.config.dynamicDrive,
      synthesisMode,
      productStatus: this.resolveProductStatus(),
    };
  }

  private collectDriveDiagnosticsFrame(driveState: DriveState): DriveDiagnosticsFrame {
    const synthesisMode = this.engine?.getActiveBackend() ?? "stopped";
    const hybrid = this.engine?.getHybridCombustionDiagnostics();
    const dynamicLayers = this.engine?.getDynamicDriveDebug() ?? [];
    if (hybrid) {
      dynamicLayers.push(
        {
          id: "v2-combustion",
          gain: hybrid.combustionGain,
          playbackRate: 1,
          fundamentalHz: hybrid.firingHz,
        },
        {
          id: "v2-support",
          gain: hybrid.supportGain,
          playbackRate: 1,
          fundamentalHz: hybrid.firingHz,
        },
        {
          id: "v2-formants",
          gain: Math.max(0, ...hybrid.formantGains),
          playbackRate: 1,
          fundamentalHz: hybrid.firingHz,
        },
      );
      if (hybrid.sampleAssisted) {
        dynamicLayers.push({
          id: "v2-recorded-samples",
          gain: 1,
          playbackRate: 1,
          fundamentalHz: hybrid.firingHz,
        });
      }
    }
    return collectDriveDiagnostics({
      sensorFusion: this.sensorFusion,
      vehicleMotion: this.lastVehicleMotion,
      driveState,
      pipeline: this.pipeline.snapshot(Date.now(), this.lastVehicleMotion.fallbackTier),
      synthesisMode,
      backend: synthesisMode,
      sampleState: hybrid?.sampleState ?? null,
      sampleFallbackReason: hybrid?.sampleFallbackReason ?? null,
      combustionExcitationMode: hybrid?.excitationMode ?? null,
      dynamicLayers,
      meter: this.safeMeter(),
      perf: this.perf,
      gains: this.engine?.getGainDiagnostics() ?? null,
    });
  }

  private recordDriveDiagnostics(driveState: DriveState) {
    const now = Date.now();
    if (now - this.diagnosticsRecordAt < 500) return;
    this.diagnosticsRecordAt = now;
    this.diagnosticsRecorder.record(this.collectDriveDiagnosticsFrame(driveState));
  }

  /** @deprecated Use ingestPhoneRelayMotion */
  ingestPhoneMotion(sample: MotionSample) {
    this.ingestPhoneRelayMotion({
      type: "motion",
      from: "phone",
      at: Date.now(),
      seq: 0,
      sample,
    });
  }

  getPipelineMetrics(): MotionPipelineMetrics {
    return this.pipeline.snapshot();
  }

  /** Latest fused motion estimate for Dynamic Drive instrumentation. */
  getVehicleMotion() {
    return this.lastVehicleMotion;
  }

  private applyMotionLatencyComp(state: DriveState): DriveState {
    const phoneLive = this.lastVehicleMotion.sourceHealth.phone;
    const relayComp = phoneLive ? this.pipeline.suggestedLatencyCompMs() : 0;
    const compMs = phoneLive
      ? Math.max(this.config.latencyCompMs, relayComp)
      : this.config.latencyCompMs;
    if (compMs <= 0) return state;
    return predictState(state, compMs);
  }

  private bindMediaSession() {
    try {
      if (typeof navigator === "undefined" || !navigator.mediaSession) return;
      const profile = getProfile(this.config.profileId);
      if (typeof MediaMetadata !== "undefined") {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: profile.name,
          artist: "ELCAMOSO",
          album: "Sound in motion",
        });
      }
      navigator.mediaSession.playbackState = this.status === "running" ? "playing" : "paused";
      navigator.mediaSession.setActionHandler("play", () => {
        if (this.status === "idle") void this.startDrive();
        else void this.resume();
      });
      navigator.mediaSession.setActionHandler("pause", () => this.stop());
      navigator.mediaSession.setActionHandler("nexttrack", () => this.stepPlaylist(1));
      navigator.mediaSession.setActionHandler("previoustrack", () => this.stepPlaylist(-1));
    } catch {
      /* In-car browsers often stub Media Session incompletely. */
    }
  }

  private stepPlaylist(dir: number) {
    const list = this.config.playlists[0];
    const ids = list?.segments?.length
      ? list.segments.map((s) => s.profileId)
      : (list?.profileIds ?? []);
    if (!ids.length) return;
    const i = Math.max(0, ids.indexOf(this.config.profileId));
    const next = ids[(i + dir + ids.length) % ids.length];
    if (next) {
      this.applyProfile(next);
      this.rulesHeld = true;
      this.emit();
    }
  }

  private async requestWake() {
    if (typeof navigator === "undefined" || !navigator.wakeLock) return;
    if (typeof document !== "undefined" && document.hidden) return;
    await this.releaseWake();
    try {
      const sentinel = await navigator.wakeLock.request("screen");
      this.wake = sentinel;
      this.wakeReleaseHandler = () => {
        this.wake = null;
        this.wakeReleaseHandler = null;
        // Browser releases wake on hide; reclaim when Drive is still live.
        if (
          this.kind === "drive" &&
          (this.status === "running" || this.status === "suspended") &&
          typeof document !== "undefined" &&
          !document.hidden
        ) {
          void this.requestWake();
        }
      };
      sentinel.addEventListener("release", this.wakeReleaseHandler);
    } catch {
      this.wake = null;
      this.wakeReleaseHandler = null;
    }
  }

  private async releaseWake() {
    if (this.wake && this.wakeReleaseHandler) {
      try {
        this.wake.removeEventListener("release", this.wakeReleaseHandler);
      } catch {
        /* */
      }
    }
    this.wakeReleaseHandler = null;
    try {
      await this.wake?.release();
    } catch {
      /* */
    }
    this.wake = null;
  }
}

let singleton: DriveSession | null = null;

export function getSession(): DriveSession {
  if (!singleton) singleton = new DriveSession();
  return singleton;
}

function newLiveSmiles() {
  return { nearRedlineMs: 0, raceModeMs: 0, peakRpmFrac: 0, launches: 0, hardMs: 0, movingMs: 0 };
}
