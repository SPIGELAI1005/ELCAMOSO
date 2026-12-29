import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ElcamosoLogo } from "@/components/ElcamosoLogo";
import { PremiumBadge } from "@/components/premium/PremiumBadge";
import { isMusicPackageProfileId } from "@/lib/entitlements/plans";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { DriveState } from "@/lib/drive/model";
import { getSession, type DriveProductStatus } from "@/lib/drive/session";
import {
  cockpitFavouriteSlots,
  cockpitSecondaryView,
  cockpitSpeedAvailability,
  cockpitTelemetryLabel,
  formatCockpitSpeed,
  stepMasterVolume,
  volumePercentLabel,
} from "@/lib/drive/cockpit-model";
import {
  applyCockpitProfileSwitch,
  createProfileSwitchController,
  favouriteSlotAccess,
} from "@/lib/drive/cockpit-profile-switch";
import { useSettings } from "@/lib/drive/useSettings";
import { useReducedMotion } from "@/lib/drive/useReducedMotion";
import { resolveDrivetrain } from "@/lib/drive/drivetrain-resolve";
import { useFeatureAccess } from "@/lib/entitlements/selectors";
import { DriveProfileBackdrop } from "@/components/drive/DriveProfileBackdrop";
import { PoliceLightShow } from "@/components/drive/PoliceLightShow";
import { PoliceRoofLights } from "@/components/drive/PoliceRoofLights";
import { ViralPartyStageLights } from "@/components/drive/ViralPartyStageLights";
import { ViralPartyLightShow } from "@/components/drive/ViralPartyLightShow";
import { ViralPartyLightToggle } from "@/components/drive/ViralPartyLightToggle";
import { DriveGenreSubtitle } from "@/components/drive/DriveGenreSubtitle";
import { DriveCarFx } from "@/components/drive/DriveCarFx";
import { DriveGallopVideo } from "@/components/drive/DriveGallopVideo";
import { POLICE_LIGHT_PROFILE_ID } from "@/lib/drive/police-lights";
import { VIRAL_PARTY_LIGHT_PROFILE_ID } from "@/lib/drive/viral-party-lights";
import {
  getProfile,
  PROFILE_CATEGORIES,
  SOUND_PROFILES,
  type SoundProfile,
} from "@/lib/sound/profiles";
import { SHIFT_MAP_PRESET_IDS, type ShiftMapPresetId } from "@/lib/powertrain/shift-presets";
import {
  moodLabel,
  motionStageIndex,
  nextMoodId,
  isSingleModePersona,
  SINGLE_MODE_MESSAGE,
  resolveActiveMoodId,
  resolveDriveShiftPersona,
} from "@/lib/drive/drive-shift-persona";
import { cn } from "@/lib/utils";
import { DRIVE_PLUS_LOCKED_MESSAGE } from "@/lib/sound/profile-access-config";
import { visibleProfileList } from "@/lib/sound/admin-only-profiles";
import { useAccount } from "@/lib/account/AccountProvider";
import { ModeTachometer } from "@/components/drive/ModeTachometer";
import {
  SignatureDriveInstrument,
  SignatureDriveSubtitle,
} from "@/components/drive/SignatureDriveInstrument";
import { signatureDriveId, signatureFlow } from "@/lib/drive/signature-display";
import { ERA_JOURNEY_ID, ERAS, eraForSpeed } from "@/lib/sound/era-journey";
import { useSessionSelector } from "@/lib/store/session-store";
import { FeedbackSheet } from "@/components/feedback/FeedbackSheet";
import { NoiseMaskingDriveToggle } from "@/components/NoiseMaskingToggle";
import { DRIVE_PILL_BADGE_ON_CLASS, DrivePillBadge } from "@/components/drive/DrivePillBadge";
import { useInboxUnread } from "@/lib/inbox/inbox";
import { track } from "@/lib/analytics/track";
import { resolveTachThemeId, type TachThemeId } from "@/lib/drive/tach-theme";

const COCKPIT_SELECT_TRIGGER =
  "h-12 min-h-12 w-full min-w-0 flex-1 rounded-full border border-border bg-background px-4 text-sm font-light shadow-none focus:ring-1 focus:ring-foreground/40 data-[state=open]:border-foreground/60";

const COCKPIT_SELECT_CONTENT =
  "max-h-[min(50vh,22rem)] overflow-y-auto rounded-2xl border border-border bg-background p-1.5 text-foreground shadow-none";

const COCKPIT_SELECT_ITEM =
  "cursor-pointer rounded-full py-2.5 pl-3.5 pr-9 text-sm font-light focus:bg-foreground focus:text-background data-[state=checked]:bg-foreground/12 data-[state=checked]:text-foreground data-[disabled]:opacity-40";

const COCKPIT_FOOTER_BTN =
  "flex h-14 min-h-14 items-center justify-center rounded-full border border-border text-[11px] tracking-[0.2em] text-muted-foreground uppercase transition-colors hover:border-foreground/60 hover:text-foreground";

/** Last portion of the tach treated as the redline zone. */
const REDLINE_ZONE_START = 0.82;
const REDLINE_COLOR = "#e53935";
const CATALOG_IDS = new Set(SOUND_PROFILES.map((p) => p.id));

function shiftPresetLabel(id: ShiftMapPresetId) {
  if (id === "legacy") return "Classic";
  if (id === "city") return "City";
  if (id === "touring") return "Touring";
  if (id === "race") return "Race";
  return "Sport";
}

function nextShiftPreset(id: ShiftMapPresetId): ShiftMapPresetId {
  const index = SHIFT_MAP_PRESET_IDS.indexOf(id);
  const next = SHIFT_MAP_PRESET_IDS[(index + 1) % SHIFT_MAP_PRESET_IDS.length];
  return next ?? "legacy";
}

export interface DriveCockpitProps {
  profile: SoundProfile;
  driveState: DriveState;
  productStatus: DriveProductStatus;
  sessionKind: string;
  /** Display speed already converted for units (km/h or mph). */
  displaySpeed: number | string;
  speedUnit: string;
  speedMps: number;
  reducedMotion?: boolean | undefined;
  onStop: () => void;
  className?: string | undefined;
  /** Dev/preview only: force a tachometer design. */
  tachThemeOverride?: TachThemeId | undefined;
  /** Dev/preview only: treat Road Noise Masking as signed-in for layout shots. */
  noiseMaskingPreviewAllowed?: boolean | undefined;
}

/** Round paddle / stop controls: 36px → 54px (+50%). */
const GEAR_ROW_BTN =
  "drive-display-round flex h-[3.375rem] w-[3.375rem] min-h-[3.375rem] min-w-[3.375rem] shrink-0 items-center justify-center rounded-full border border-border text-[0.8125rem] leading-none tracking-[0.08em] text-muted-foreground uppercase transition-colors hover:border-foreground/60 hover:text-foreground disabled:pointer-events-none disabled:opacity-35";

function CockpitGearLadder({
  gearCount,
  activeGear,
  shifting,
  reducedMotion,
  modeLabel,
  stageNames,
  onStop,
  onGearDown,
  onGearUp,
  onCycleMode,
  modeLocked = false,
}: {
  gearCount: number;
  activeGear: number;
  shifting: boolean;
  reducedMotion: boolean;
  modeLabel: string | null;
  stageNames: readonly string[] | null;
  onStop: () => void;
  onGearDown: () => void;
  onGearUp: () => void;
  onCycleMode: (() => void) | null;
  modeLocked?: boolean;
}) {
  if (gearCount < 2) return null;
  const inNeutral = activeGear < 1;
  const active = inNeutral ? 0 : Math.min(gearCount, Math.max(1, Math.round(activeGear)));
  // From N, either paddle engages 1st; otherwise adjacent gears only.
  const canDown = !shifting && (inNeutral || active > 1);
  const canUp = !shifting && (inNeutral || active < gearCount);

  return (
    <div
      className="mt-2 grid w-full grid-cols-2 items-center gap-x-2 gap-y-2.5"
      role="group"
      aria-label={
        shifting ? `Shifting to gear ${active || 1}` : inNeutral ? "Neutral" : `Gear ${active}`
      }
    >
      {/* Equal thirds: gears in the middle column stay on the tach center. */}
      <div className="flex min-h-[3.375rem] min-w-0 items-center justify-end gap-2">
        <button
          type="button"
          onClick={onStop}
          className={cn(
            GEAR_ROW_BTN,
            "border-[color-mix(in_oklab,var(--cockpit-redline)_70%,transparent)] font-semibold tracking-[0.14em] text-[var(--cockpit-redline)] hover:border-[var(--cockpit-redline)] hover:text-[var(--cockpit-redline)] bg-[color-mix(in_oklab,var(--cockpit-redline)_8%,transparent)]",
          )}
          aria-label="Stop Drive"
          data-inline-drive-stop
        >
          Stop
        </button>
        <button
          type="button"
          onClick={onGearDown}
          disabled={!canDown}
          className={GEAR_ROW_BTN}
          aria-label="Gear down"
        >
          Down
        </button>
      </div>
      <div
        className="pointer-events-none col-span-2 row-start-1 mx-auto flex w-full max-w-[18rem] min-w-0 items-center justify-center gap-1 overflow-hidden px-0.5 sm:max-w-[22rem] sm:gap-1.5"
        role="status"
      >
        {Array.from({ length: gearCount }, (_, i) => i + 1).map((gear) => {
          const isActive = !inNeutral && gear === active;
          const tick = stageNames?.[gear - 1];
          return (
            <span
              key={gear}
              title={tick ?? String(gear)}
              className={cn(
                "flex h-6 min-w-6 max-w-[2.75rem] shrink items-center sm:h-7 sm:min-w-7 sm:shrink-0 justify-center rounded-full px-1 text-[10px] tracking-wide transition-[transform,background-color,color,box-shadow] duration-200",
                tick ? "truncate" : "tabular-nums text-[11px]",
                isActive ? "bg-foreground text-background" : "text-muted-foreground/55",
                isActive && shifting && !reducedMotion
                  ? "scale-110 shadow-[0_0_0_2px_var(--cockpit-redline)]"
                  : null,
                isActive && !reducedMotion ? "scale-105" : null,
              )}
            >
              {tick ? tick.slice(0, 4) : gear}
            </span>
          );
        })}
        {modeLabel ? (
          <span
            className="ml-1 max-w-[4.75rem] shrink-0 truncate whitespace-nowrap rounded-full bg-foreground px-2 py-1 text-[9px] leading-none tracking-[0.08em] text-background uppercase"
            aria-hidden="true"
          >
            {modeLabel}
          </span>
        ) : null}
      </div>
      <div className="flex min-h-[3.375rem] min-w-0 items-center justify-start gap-2">
        <button
          type="button"
          onClick={onGearUp}
          disabled={!canUp}
          className={GEAR_ROW_BTN}
          aria-label="Gear up"
        >
          Up
        </button>
        {onCycleMode ? (
          <button
            type="button"
            onClick={onCycleMode}
            className={cn(GEAR_ROW_BTN, modeLocked && "opacity-35")}
            aria-disabled={modeLocked || undefined}
            aria-label={
              modeLocked
                ? `Mode ${modeLabel}. One mode available.`
                : `Mode ${modeLabel}. Tap to cycle.`
            }
          >
            Mode
          </button>
        ) : null}
        {modeLabel ? (
          <span
            className="hidden whitespace-nowrap rounded-full bg-foreground px-2.5 py-1.5 text-[9px] leading-none tracking-[0.08em] text-background uppercase"
            role="status"
            aria-live="polite"
            aria-label={`Mode ${modeLabel}`}
          >
            {modeLabel}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function useFullscreenAvailable() {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    setOk(typeof document !== "undefined" && Boolean(document.documentElement.requestFullscreen));
  }, []);
  return ok;
}

/**
 * Premium Drive Cockpit - motion-locked, uncluttered, design-token UI.
 * Shared settings.profileId / volume with Settings; favourites strip for fast switches.
 */
export function DriveCockpit({
  profile,
  driveState,
  productStatus,
  sessionKind,
  displaySpeed,
  speedUnit,
  speedMps,
  reducedMotion: reducedMotionProp,
  onStop,
  className,
  tachThemeOverride,
  noiseMaskingPreviewAllowed = false,
}: DriveCockpitProps) {
  const { settings, update } = useSettings();
  const { isAdmin } = useAccount();
  const reducedMotionHook = useReducedMotion();
  const reducedMotion = reducedMotionProp ?? reducedMotionHook;
  const { canDriveWithProfile } = useFeatureAccess();
  const switchCtrl = useRef(createProfileSwitchController());
  const [switchStatus, setSwitchStatus] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const volumeBeforeMute = useRef(settings.volume > 0 ? settings.volume : 0.35);
  const fullscreenOk = useFullscreenAvailable();
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [soundsOpen, setSoundsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const unread = useInboxUnread();
  /** Thematic stage paddle hold (continuous personas). */
  const [stageOverride, setStageOverride] = useState<number | null>(null);
  const stageHoldTimer = useRef(0);

  const freshness = driveState.powertrain?.speedFreshness ?? null;
  const availability = cockpitSpeedAvailability({
    productStatus,
    speedFreshness: freshness,
    sessionKind,
  });
  const signatureId = signatureDriveId(profile.id);
  const eraJourney = profile.id === ERA_JOURNEY_ID;
  const eraStatus = useSessionSelector((snap) => ({
    index: snap.eraJourney?.index ?? null,
    incoming: snap.eraJourney?.incoming ?? null,
    transitioning: snap.eraJourney?.transitioning ?? false,
  }));
  const era = ERAS[eraStatus.index ?? eraForSpeed(driveState.speed * 3.6)] ?? ERAS[0];
  const nextEra = eraStatus.incoming !== null ? ERAS[eraStatus.incoming] : undefined;
  const eraCaption = { en: "Simulated era", de: "Simulierte Epoche", ro: "Epocă simulată" }[
    settings.language
  ];
  // The chronograph keeps the user's playful light-speed fraction, but real road
  // speed remains large and readable in the selected metric/imperial units.
  const chronographLightSpeed = signatureId === "time-machine" && speedUnit === "c";
  const primarySpeedUnit = chronographLightSpeed
    ? settings.units === "imperial"
      ? "mph"
      : "km/h"
    : speedUnit;
  const primaryDisplaySpeed = chronographLightSpeed
    ? Math.round(Math.max(0, speedMps) * (settings.units === "imperial" ? 2.236936 : 3.6))
    : displaySpeed;
  const speedView = formatCockpitSpeed(
    speedMps,
    signatureId && !Number.isFinite(speedMps) ? "unavailable" : availability,
    primarySpeedUnit,
    primaryDisplaySpeed,
  );
  const signature = signatureId
    ? signatureFlow(signatureId, settings.language, driveState, availability)
    : null;
  const drivetrain = useMemo(() => resolveDrivetrain(profile), [profile]);
  const gearRatioCount = drivetrain.personality.transmission.gearRatios.length;
  const shiftPersona = useMemo(
    () => resolveDriveShiftPersona(profile, gearRatioCount),
    [profile, gearRatioCount],
  );
  const secondary = cockpitSecondaryView(profile, driveState, {
    stageOverride,
    gearRatioCount,
  });
  const redline = drivetrain.personality.engine.redlineRpm;
  const idle = drivetrain.personality.engine.idleRpm;
  const rpm = driveState.powertrain?.rpm ?? driveState.rpm;
  const showTachRedline = secondary.showRpm && secondary.kind === "gear";
  const arcProgress =
    showTachRedline && redline > idle
      ? Math.min(1, Math.max(0, (rpm - idle) / (redline - idle)))
      : secondary.arcProgress;
  const isShifting = Boolean(driveState.powertrain?.shifting ?? driveState.isShifting);
  const inRedline = showTachRedline && arcProgress >= REDLINE_ZONE_START;

  const catalog = useMemo(() => visibleProfileList(SOUND_PROFILES, isAdmin), [isAdmin]);
  const catalogIds = useMemo(() => new Set(catalog.map((p) => p.id)), [catalog]);

  const favourites = useMemo(
    () => cockpitFavouriteSlots(settings.favourites, catalogIds, 3),
    [settings.favourites, catalogIds],
  );

  const soundGroups = useMemo(
    () =>
      PROFILE_CATEGORIES.map((category) => ({
        category,
        profiles: catalog.filter((p) => p.category === category),
      })).filter((group) => group.profiles.length > 0),
    [catalog],
  );

  const telemetry = cockpitTelemetryLabel(productStatus);
  const showShiftPreset = shiftPersona.modeBinding === "shift-map";
  const activeMoodId = resolveActiveMoodId(
    shiftPersona,
    settings.driveMoodByProfile[profile.id],
    settings.shiftMapPreset,
  );
  const activeMoodLabel = moodLabel(shiftPersona, activeMoodId);
  const tachThemeId =
    tachThemeOverride ??
    resolveTachThemeId({
      profileId: profile.id,
      category: profile.category,
      modeBinding: shiftPersona.modeBinding,
      modeId: activeMoodId,
      speedUnit,
    });
  const firstMood = useRef(true);
  useEffect(() => {
    if (firstMood.current) {
      firstMood.current = false;
      return;
    }
    track("shift_mode", {
      mode: String(activeMoodId),
      profileId: profile.id,
      test: isAdmin || settings.demoMotion,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMoodId]);
  useEffect(() => {
    getSession().setSmilesHint({ raceMode: tachThemeId === "race", redlineRpm: redline });
  }, [tachThemeId, redline]);
  const usesPowertrainGears = shiftPersona.modeBinding === "shift-map";
  const [modeNotice, setModeNotice] = useState(false);
  const modeNoticeTimer = useRef<number | null>(null);
  useEffect(() => {
    setModeNotice(false);
    return () => {
      if (modeNoticeTimer.current) window.clearTimeout(modeNoticeTimer.current);
    };
  }, [profile.id]);
  const ladderCount = shiftPersona.ladderCount ?? 0;
  const motionStage = motionStageIndex(driveState, Math.max(2, ladderCount || 2));
  const activeLadderGear = usesPowertrainGears
    ? (driveState.powertrain?.gear ?? driveState.gear)
    : (stageOverride ?? motionStage);

  useEffect(() => {
    setStageOverride(null);
    if (stageHoldTimer.current) window.clearTimeout(stageHoldTimer.current);
  }, [profile.id]);

  useEffect(() => {
    return () => {
      if (stageHoldTimer.current) window.clearTimeout(stageHoldTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!muted && settings.volume > 0) volumeBeforeMute.current = settings.volume;
  }, [settings.volume, muted]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  useEffect(() => {
    if (!switchStatus) return;
    const t = window.setTimeout(() => setSwitchStatus(null), 2800);
    return () => window.clearTimeout(t);
  }, [switchStatus]);

  async function selectProfile(profileId: string) {
    const gen = switchCtrl.current.request(profileId);
    const outcome = await applyCockpitProfileSwitch({
      profileId,
      activeProfileId: settings.profileId,
      generation: gen,
      isCurrent: (g) => switchCtrl.current.isCurrent(g),
      canDriveWithProfile,
      apply: (id) => {
        update({ profileId: id });
      },
    });
    if (outcome === "locked") {
      setSwitchStatus(
        isMusicPackageProfileId(profileId) ? "Part of Drive the Music." : DRIVE_PLUS_LOCKED_MESSAGE,
      );
      return;
    }
    if (outcome === "failed") {
      setSwitchStatus("Sound switch failed - keeping current");
      return;
    }
    if (outcome === "stale" || outcome === "same") return;
    setSwitchStatus(null);
  }

  async function pickSound(profileId: string) {
    setSoundsOpen(false);
    await selectProfile(profileId);
  }

  function nudgeVolume(dir: 1 | -1) {
    if (muted) {
      setMuted(false);
      const restored = stepMasterVolume(volumeBeforeMute.current, dir);
      update({ volume: restored });
      return;
    }
    update({ volume: stepMasterVolume(settings.volume, dir) });
  }

  function toggleMute() {
    if (muted) {
      setMuted(false);
      update({ volume: volumeBeforeMute.current > 0 ? volumeBeforeMute.current : 0.35 });
      return;
    }
    if (settings.volume > 0) volumeBeforeMute.current = settings.volume;
    setMuted(true);
    update({ volume: 0 });
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        return;
      }
      await document.documentElement.requestFullscreen();
    } catch {
      /* browser / device restriction - optional enhancement */
    }
  }

  const effectiveVolume = muted ? 0 : settings.volume;

  return (
    <div
      className={cn(
        "drive-cockpit relative z-[1] flex flex-1 flex-col text-foreground",
        "px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-8",
        className,
      )}
      style={{ ["--cockpit-redline" as string]: REDLINE_COLOR }}
      data-testid="drive-cockpit"
    >
      <DriveProfileBackdrop profileId={profile.id} className="z-0" />
      <DriveCarFx
        profileId={profile.id}
        speed={driveState.speed}
        engineRunning={productStatus !== "idle"}
        reducedMotion={reducedMotion}
        className="z-0"
      />
      <DriveGallopVideo
        profileId={profile.id}
        speed={driveState.speed}
        reducedMotion={reducedMotion}
        className="z-0"
      />
      {profile.id === POLICE_LIGHT_PROFILE_ID ? (
        <PoliceRoofLights speed={driveState.speed} reducedMotion={reducedMotion} className="z-0" />
      ) : null}
      {profile.id === POLICE_LIGHT_PROFILE_ID ? (
        <PoliceLightShow speed={driveState.speed} reducedMotion={reducedMotion} className="z-0" />
      ) : null}
      {profile.id === VIRAL_PARTY_LIGHT_PROFILE_ID ? (
        <ViralPartyStageLights
          speed={driveState.speed}
          reducedMotion={reducedMotion}
          className="z-0"
        />
      ) : null}
      {profile.id === VIRAL_PARTY_LIGHT_PROFILE_ID ? (
        <ViralPartyLightShow
          speed={driveState.speed}
          reducedMotion={reducedMotion}
          className="z-0"
        />
      ) : null}

      <header className="drive-cockpit__header relative z-[1] grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2 sm:gap-3">
        <ElcamosoLogo
          variant="full"
          intensity={Math.min(1, Math.max(driveState.load, driveState.throttle))}
          reducedMotion={reducedMotion}
          className="justify-self-start"
          wordmarkClassName="tracking-[0.28em] max-sm:!hidden"
        />
        <div className="min-w-0 max-w-[min(56vw,28rem)] justify-self-center text-center">
          <p className="truncate text-sm font-light tracking-[0.04em] sm:text-base">
            {profile.name}
          </p>
          <DriveGenreSubtitle profileId={profile.id} />
          <SignatureDriveSubtitle profileId={profile.id} locale={settings.language} />
          {switchStatus ? (
            <p
              className="mt-0.5 truncate text-[11px] tracking-[0.12em] text-muted-foreground uppercase"
              role="status"
            >
              {switchStatus}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col items-end gap-1 justify-self-end sm:gap-1.5">
          <div className="flex items-center gap-2 sm:gap-3">
            <p
              className="flex h-10 items-center text-[10px] tracking-[0.28em] text-muted-foreground uppercase"
              aria-label={telemetry ? `Motion ${telemetry}` : "Motion"}
            >
              {telemetry || "\u00a0"}
            </p>
            <button
              type="button"
              data-testid="open-feedback"
              aria-label={unread ? `Messages (${unread} new)` : "Messages and feedback"}
              title="Feedback"
              onClick={() => setFeedbackOpen(true)}
              className="drive-display-feedback relative flex h-10 w-[3.75rem] shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-foreground/80 shadow-[0_0_14px_rgba(229,57,53,0.18)] backdrop-blur-md transition-colors hover:border-[#e53935]/60 hover:text-foreground"
            >
              <svg
                viewBox="-2 0 94 72"
                fill="none"
                aria-hidden="true"
                className="h-6 w-auto overflow-visible"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {/* "O" of the ELCAMOSO mark as a chat bubble (gap + tail bottom-left). */}
                <path d="M9.6 49.4 A17 17 0 1 1 15.5 52.4" strokeWidth="3.4" />
                <path d="M15.5 52.4 L4 57 L9.6 49.4" strokeWidth="3.4" />
                <circle cx="13.5" cy="36" r="1.9" fill="currentColor" stroke="none" />
                <circle cx="20" cy="36" r="1.9" fill="currentColor" stroke="none" />
                <circle cx="26.5" cy="36" r="1.9" fill="currentColor" stroke="none" />
                <path d="M40 14 C 52 24, 52 48, 40 58" strokeWidth="3.2" />
                <path d="M54 9 C 69 22, 69 50, 54 63" strokeWidth="3.0" opacity="0.85" />
                <path d="M68 4 C 86 20, 86 52, 68 68" strokeWidth="2.8" opacity="0.7" />
              </svg>
              {unread > 0 ? (
                <DrivePillBadge testId="inbox-badge" className={DRIVE_PILL_BADGE_ON_CLASS}>
                  {unread > 9 ? "9+" : unread}
                </DrivePillBadge>
              ) : null}
            </button>
          </div>
          <NoiseMaskingDriveToggle previewAllowed={noiseMaskingPreviewAllowed} />
          {profile.id === VIRAL_PARTY_LIGHT_PROFILE_ID ? (
            <ViralPartyLightToggle reducedMotion={reducedMotion} />
          ) : null}
        </div>
      </header>

      <div className="drive-display-primary-stop relative z-[1] mt-2 hidden w-full justify-center">
        <button
          type="button"
          className="drive-display-stop inline-flex min-w-32 items-center justify-center rounded-full border border-[#e53935]/75 bg-black/70 px-6 text-sm font-medium tracking-[0.16em] text-[#ff7771] uppercase hover:bg-[#e53935]/15 focus-visible:outline-2 focus-visible:outline-offset-2"
          onClick={onStop}
        >
          Stop Drive
        </button>
      </div>

      <section
        className="drive-cockpit__centre relative z-[1] mx-auto flex min-h-0 w-full max-w-lg flex-1 flex-col items-center justify-center py-2 sm:py-4"
        aria-label="Speed and drivetrain"
      >
        <div className="drive-display-instrument relative mx-auto mt-3 aspect-square w-[min(58vw,220px)] max-w-full place-items-center sm:mt-5 sm:w-[280px]">
          {signatureId && signature ? (
            <SignatureDriveInstrument profileId={signatureId} response={signature.response} />
          ) : (
            <ModeTachometer
              themeId={tachThemeId}
              introKey={`${profile.id}:${activeMoodId}`}
              progress={arcProgress}
              size={300}
              reducedMotion={reducedMotion}
              redlineRpm={showTachRedline ? redline : null}
              showZone={showTachRedline || tachThemeId === "rocket" || tachThemeId === "warp"}
              raceReadout={
                tachThemeId === "race"
                  ? {
                      gear: String(secondary.value),
                      speed: String(speedView.value),
                      unit: speedUnit,
                      rpmText: secondary.showRpm ? secondary.rpmText : null,
                    }
                  : null
              }
            />
          )}
          <div
            className={cn(
              "absolute inset-0 z-[1] flex flex-col items-center justify-center px-5 text-center",
              !signatureId && tachThemeId === "race" && "sr-only",
            )}
          >
            {eraJourney ? (
              <p
                data-testid="era-journey-year"
                className="mb-1 text-[clamp(0.65rem,2vw,0.9rem)] tracking-[0.12em] font-medium text-[#f1d29a]"
              >
                {era.year}
              </p>
            ) : null}
            <p
              className={cn(
                "drive-cockpit__speed font-extralight tabular-nums leading-none tracking-tight transition-colors duration-200",
                inRedline ? "text-[var(--cockpit-redline)]" : null,
                primarySpeedUnit === "c" ? "!text-[clamp(1.6rem,7vw,3rem)]" : null,
              )}
              aria-live="off"
            >
              {speedView.value}
            </p>
            {speedView.showUnit ? (
              <p
                className={cn(
                  "mt-1.5 text-[11px] tracking-[0.34em] text-muted-foreground uppercase",
                  primarySpeedUnit === "c" ? "tracking-[0.22em]" : null,
                )}
              >
                {primarySpeedUnit === "c" ? "of light speed" : primarySpeedUnit}
              </p>
            ) : null}
            {speedView.showUnit && speedUnit === "c" ? (
              <p className="mt-1 text-[10px] tracking-[0.18em] text-muted-foreground tabular-nums">
                {chronographLightSpeed
                  ? `${displaySpeed} c`
                  : `≈ ${Math.round(Math.max(0, speedMps) * 3.6)} km/h`}
              </p>
            ) : null}
            {speedView.caption ? (
              <p className="mt-1.5 max-w-[16rem] text-[10px] tracking-[0.18em] text-muted-foreground uppercase">
                {speedView.caption}
              </p>
            ) : null}
          </div>
        </div>

        {signature ? (
          <div
            className="mt-2 flex w-full flex-col items-center gap-1 sm:mt-3"
            data-testid="signature-drive-readout"
          >
            <p className="text-[10px] tracking-[0.23em] uppercase text-muted-foreground">
              {eraJourney ? eraCaption : signature.label}
            </p>
            <p
              className="text-xl font-light sm:text-2xl"
              style={{ color: signatureId === "time-machine" ? "#f1d29a" : "#b6dcca" }}
              aria-live="off"
            >
              {eraJourney ? (
                <span data-testid="era-journey-source">{era.name}</span>
              ) : (
                signature.value
              )}
            </p>
            {eraJourney && eraStatus.transitioning && nextEra ? (
              <p
                className="text-[10px] tracking-wide text-[#f1d29a]"
                aria-live="off"
                data-testid="era-journey-transition"
              >
                → {nextEra.year}
              </p>
            ) : null}
            <button
              type="button"
              data-inline-drive-stop
              className="drive-display-stop mt-1 flex min-h-14 min-w-32 items-center justify-center rounded-full border border-[#e53935]/75 bg-black/70 px-6 text-sm font-medium tracking-[0.16em] text-[#ff7771] uppercase hover:bg-[#e53935]/15 focus-visible:outline-2 focus-visible:outline-offset-2"
              onClick={onStop}
            >
              Stop Drive
            </button>
          </div>
        ) : (
          <div className="mt-2 flex w-full flex-col items-center gap-0.5 sm:mt-3 sm:gap-1">
            {/* Race dash already shows gear + rpm inside the tach: hide the duplicate row
              but keep its space so the controls below never shift between modes. */}
            <div
              className={cn("flex items-baseline gap-3", tachThemeId === "race" && "invisible")}
              aria-hidden={tachThemeId === "race" ? true : undefined}
            >
              <p
                className={cn(
                  "text-3xl font-extralight tabular-nums transition-colors duration-200 sm:text-4xl",
                  isShifting ? "text-[var(--cockpit-redline)]" : null,
                )}
                aria-live="off"
              >
                {secondary.value}
              </p>
              {secondary.showRpm ? (
                <p
                  className={cn(
                    "text-lg font-light tabular-nums sm:text-xl",
                    inRedline ? "text-[var(--cockpit-redline)]" : "text-muted-foreground",
                  )}
                  aria-live="off"
                >
                  {secondary.rpmText}
                </p>
              ) : null}
            </div>
            <p
              className={cn(
                "text-[10px] tracking-[0.28em] text-muted-foreground uppercase",
                tachThemeId === "race" && "invisible",
              )}
            >
              {secondary.label}
              {secondary.showRpm ? " · Rev" : ""}
            </p>
            {secondary.kind === "gear" && ladderCount >= 2 ? (
              <CockpitGearLadder
                gearCount={ladderCount}
                activeGear={activeLadderGear}
                shifting={usesPowertrainGears && isShifting}
                reducedMotion={reducedMotion}
                modeLabel={activeMoodLabel}
                stageNames={usesPowertrainGears ? null : shiftPersona.stageNames}
                onStop={onStop}
                onGearDown={() => {
                  if (usesPowertrainGears) {
                    getSession().requestManualShift("down");
                    return;
                  }
                  const current = stageOverride ?? motionStage;
                  const next = current < 1 ? 1 : Math.max(1, current - 1);
                  setStageOverride(next);
                  if (stageHoldTimer.current) window.clearTimeout(stageHoldTimer.current);
                  stageHoldTimer.current = window.setTimeout(() => setStageOverride(null), 2200);
                }}
                onGearUp={() => {
                  if (usesPowertrainGears) {
                    getSession().requestManualShift("up");
                    return;
                  }
                  const current = stageOverride ?? motionStage;
                  const next = current < 1 ? 1 : Math.min(ladderCount, current + 1);
                  setStageOverride(next);
                  if (stageHoldTimer.current) window.clearTimeout(stageHoldTimer.current);
                  stageHoldTimer.current = window.setTimeout(() => setStageOverride(null), 2200);
                }}
                modeLocked={isSingleModePersona(shiftPersona)}
                onCycleMode={() => {
                  if (isSingleModePersona(shiftPersona)) {
                    setModeNotice(true);
                    if (modeNoticeTimer.current) window.clearTimeout(modeNoticeTimer.current);
                    modeNoticeTimer.current = window.setTimeout(() => setModeNotice(false), 1800);
                    return;
                  }
                  if (shiftPersona.modeBinding === "shift-map") {
                    update({ shiftMapPreset: nextShiftPreset(settings.shiftMapPreset) });
                    return;
                  }
                  const next = nextMoodId(shiftPersona, activeMoodId);
                  update({
                    driveMoodByProfile: {
                      ...settings.driveMoodByProfile,
                      [profile.id]: next,
                    },
                  });
                }}
              />
            ) : (
              <button
                type="button"
                data-inline-drive-stop
                className={cn(
                  COCKPIT_FOOTER_BTN,
                  "drive-display-fallback-stop drive-display-stop mt-2 hidden min-w-32 px-4 text-foreground",
                )}
                onClick={onStop}
              >
                Stop Drive
              </button>
            )}
            {modeNotice ? (
              <p
                role="status"
                aria-live="polite"
                className="rounded-full bg-foreground px-3 py-1.5 text-[10px] tracking-[0.12em] text-background uppercase"
              >
                {SINGLE_MODE_MESSAGE}
              </p>
            ) : null}
            <p className="text-[10px] tracking-[0.16em] text-muted-foreground/80 uppercase">
              {secondary.simulatedCaption}
            </p>
          </div>
        )}
      </section>

      <footer className="drive-cockpit__footer relative z-[1] mx-auto flex w-full max-w-lg flex-col gap-3 pt-1 sm:gap-4 sm:pt-2">
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Favourite sounds">
          {([0, 1, 2] as const).map((slot) => {
            const id = favourites[slot];
            if (!id) {
              return (
                <div
                  key={`empty-${slot}`}
                  className="flex h-14 items-center justify-center rounded-full border border-border/50 text-[10px] tracking-[0.16em] text-muted-foreground/50 uppercase"
                  aria-hidden="true"
                >
                  —
                </div>
              );
            }
            const favProfile = getProfile(id);
            const access = favouriteSlotAccess(id, canDriveWithProfile);
            const active = id === profile.id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => void selectProfile(id)}
                aria-pressed={active}
                aria-label={`${favProfile.name}${access === "locked" ? ", locked" : ""}`}
                className={cn(
                  "flex h-14 min-h-14 items-center justify-center truncate rounded-full border px-2 text-[11px] tracking-[0.12em] uppercase transition-colors",
                  active
                    ? "border-foreground bg-foreground text-background"
                    : "border-border text-foreground hover:border-foreground/60",
                  access === "locked" ? "opacity-55" : "",
                )}
              >
                <span className="truncate">{favProfile.name}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setSoundsOpen(true)}
            className={COCKPIT_FOOTER_BTN}
            aria-haspopup="dialog"
            aria-expanded={soundsOpen}
          >
            All sounds
          </button>
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={COCKPIT_FOOTER_BTN}
            aria-haspopup="dialog"
            aria-expanded={moreOpen}
          >
            More
          </button>
        </div>

        <div
          className="flex items-center justify-between gap-2"
          role="group"
          aria-label="Master volume"
        >
          <button
            type="button"
            onClick={() => nudgeVolume(-1)}
            className="drive-display-round flex h-14 w-14 min-h-14 min-w-14 items-center justify-center rounded-full border border-border text-lg"
            aria-label="Volume down"
          >
            −
          </button>
          <button
            type="button"
            onClick={toggleMute}
            className={cn(
              "flex h-14 min-h-14 flex-1 items-center justify-center rounded-full border px-4 text-[11px] tracking-[0.2em] uppercase",
              muted || effectiveVolume <= 0
                ? "border-foreground bg-foreground text-background"
                : "border-border text-muted-foreground",
            )}
            aria-pressed={muted || effectiveVolume <= 0}
            aria-label={muted || effectiveVolume <= 0 ? "Unmute" : "Mute"}
          >
            {volumePercentLabel(effectiveVolume, muted)}
          </button>
          <button
            type="button"
            onClick={() => nudgeVolume(1)}
            className="drive-display-round flex h-14 w-14 min-h-14 min-w-14 items-center justify-center rounded-full border border-border text-lg"
            aria-label="Volume up"
          >
            +
          </button>
        </div>
      </footer>

      <Sheet open={soundsOpen} onOpenChange={setSoundsOpen}>
        <SheetContent
          side="bottom"
          className="flex max-h-[min(78vh,36rem)] flex-col gap-0 rounded-t-3xl border-border px-0 pb-[max(1rem,env(safe-area-inset-bottom))]"
        >
          <SheetHeader className="shrink-0 space-y-1 border-b border-border px-6 pb-4 text-left">
            <SheetTitle className="font-light tracking-[0.18em] uppercase">Sounds</SheetTitle>
            <SheetDescription className="text-xs text-muted-foreground">
              Tap a sound to switch. Favourites stay one tap on the cluster.
            </SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3">
            {soundGroups.map(({ category, profiles }) => (
              <div key={category} className="mb-3">
                <p className="px-3 py-1.5 text-[10px] tracking-[0.22em] text-muted-foreground uppercase">
                  {category}
                </p>
                <div className="flex flex-col gap-1">
                  {profiles.map((item) => {
                    const locked = !canDriveWithProfile(item.id);
                    const active = item.id === profile.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-disabled={(locked && !active) || undefined}
                        onClick={() => {
                          if (locked && !active) {
                            setSwitchStatus(
                              isMusicPackageProfileId(item.id)
                                ? "Part of Drive the Music."
                                : DRIVE_PLUS_LOCKED_MESSAGE,
                            );
                            return;
                          }
                          void pickSound(item.id);
                        }}
                        className={cn(
                          "flex w-full items-start justify-between gap-3 rounded-2xl px-3 py-3 text-left transition-colors",
                          active
                            ? "bg-foreground text-background"
                            : locked
                              ? "cursor-not-allowed text-muted-foreground/50"
                              : "hover:bg-secondary",
                        )}
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-light">{item.name}</span>
                          <span
                            className={cn(
                              "mt-0.5 block line-clamp-1 text-[11px]",
                              active ? "text-background/70" : "text-muted-foreground",
                            )}
                          >
                            {item.traits.join(" · ")}
                          </span>
                        </span>
                        {locked ? (
                          <PremiumBadge
                            className="mt-0.5 shrink-0"
                            label={isMusicPackageProfileId(item.id) ? "Drive the Music" : "Drive+"}
                          />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </SheetContent>
      </Sheet>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent
          side="bottom"
          className="flex flex-col gap-4 rounded-t-3xl border-border px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-6"
        >
          <SheetHeader className="space-y-1 text-left">
            <SheetTitle className="font-light tracking-[0.18em] uppercase">More</SheetTitle>
            <SheetDescription className="text-xs text-muted-foreground">
              Secondary drive controls. Keep your eyes on the road.
            </SheetDescription>
          </SheetHeader>

          {showShiftPreset ? (
            <div className="flex min-h-12 items-center gap-3">
              <span className="shrink-0 text-[10px] tracking-[0.2em] text-muted-foreground uppercase">
                Mode
              </span>
              <Select
                value={settings.shiftMapPreset}
                onValueChange={(id) => update({ shiftMapPreset: id as ShiftMapPresetId })}
              >
                <SelectTrigger className={COCKPIT_SELECT_TRIGGER} aria-label="Shift preset">
                  <SelectValue>{shiftPresetLabel(settings.shiftMapPreset)}</SelectValue>
                </SelectTrigger>
                <SelectContent position="item-aligned" className={COCKPIT_SELECT_CONTENT}>
                  {SHIFT_MAP_PRESET_IDS.map((id) => (
                    <SelectItem key={id} value={id} className={COCKPIT_SELECT_ITEM}>
                      {shiftPresetLabel(id)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-2">
            {fullscreenOk ? (
              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                className={COCKPIT_FOOTER_BTN}
                aria-pressed={isFullscreen}
              >
                {isFullscreen ? "Exit full" : "Fullscreen"}
              </button>
            ) : (
              <span />
            )}
            <Link to="/settings" onClick={() => setMoreOpen(false)} className={COCKPIT_FOOTER_BTN}>
              Settings
            </Link>
          </div>
        </SheetContent>
      </Sheet>

      <FeedbackSheet
        open={feedbackOpen}
        onOpenChange={setFeedbackOpen}
        soundProfileId={profile.id}
        soundProfileName={profile.name}
        screen="drive"
      />
    </div>
  );
}
