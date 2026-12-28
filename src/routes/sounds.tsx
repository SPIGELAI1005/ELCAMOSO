import { DrivingInteractionGate } from "@/components/DrivingInteractionGate";
import {
  discoveryProfiles,
  clearRecentSounds,
  type DiscoveryCollection,
} from "@/lib/sound/discovery";
import { useRecentSounds } from "@/lib/sound/useRecentSounds";
import { Play, Star } from "lucide-react";
import { UiIcon } from "@/components/ui/ui-icon";
import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { createSeoHeadFromPath } from "@/lib/seo";
import { ElcamosoMark } from "@/components/ElcamosoLogo";
import { AuditionPanel } from "@/components/AuditionPanel";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { allProfiles, getProfile, type SoundProfile } from "@/lib/sound/profiles";
import { useSettings } from "@/lib/drive/useSettings";
import { useReducedMotion } from "@/lib/drive/useReducedMotion";
import { getSession, prefetchSoundEngine } from "@/lib/drive/session";
import { useSessionSelector } from "@/lib/store/session-store";
import { exportSoundPack, importSoundPack, getProfileGain, getTuning } from "@/lib/drive/settings";
import { needsIntenseConfirm } from "@/lib/drive/safety";
import { t } from "@/lib/i18n";
import { FindSoundPanel } from "@/components/FindSoundPanel";
import { useFeatureAccess } from "@/lib/entitlements/selectors";
import { useAccount } from "@/lib/account/AccountProvider";
import {
  isAdminOnlyProfile,
  resolveVisibleProfileId,
  visibleProfileList,
} from "@/lib/sound/admin-only-profiles";
import { isMusicPackageProfileId } from "@/lib/entitlements/plans";
import {
  DRIVE_SPECIAL_BADGE,
  DRIVE_SPECIAL_PURPLE,
  driveSpecialBannerText,
  driveSpecialName,
  driveSpecialSignUpDescription,
  driveSpecialSoundsHint,
  isDriveSpecialActive,
} from "@/lib/billing/drive-special";
import { AccountSignInDialog } from "@/components/AccountSignInDialog";
import { GENRE_ITEM_PREFIX, driveSpecialGenreItem } from "@/lib/billing/drive-special-genres";
import { driveSpecialPinned } from "@/lib/sound/sound-menu-search";
import {
  CHRISTMAS_RED,
  CHRISTMAS_RED_TEXT,
  CHRISTMAS_SPECIAL_NAME,
  christmasSoundsHint,
  christmasSpecialPinned,
  isChristmasSpecialActive,
  isChristmasSpecialProfile,
} from "@/lib/billing/christmas-special";
import { setGenreChoice } from "@/lib/symphony/adaptive/genre-store";
import { SoundProfileAccessIndicator } from "@/components/SoundProfileAccessIndicator";
import { UpgradePrompt } from "@/components/premium/UpgradePrompt";
import { trackMonetizationEvent } from "@/lib/telemetry/monetization-analytics";
import { chromeStickyTopClass, isLiveSessionStatus } from "@/lib/ui/chrome";
import {
  SOUND_MOODS,
  groupProfilesBySection,
  previewVerb,
  searchProfiles,
  type SoundMood,
} from "@/lib/sound/moods";

export const Route = createFileRoute("/sounds")({
  component: () => (
    <DrivingInteractionGate surface="discover">
      <Sounds />
    </DrivingInteractionGate>
  ),
  head: () => createSeoHeadFromPath("/sounds"),
});

function Sounds() {
  useEffect(() => {
    void prefetchSoundEngine();
  }, []);
  const { settings, update } = useSettings();
  const access = useFeatureAccess();
  const { isAuthenticated, isAdmin } = useAccount();
  const specialActive = isDriveSpecialActive();
  const specialName = driveSpecialName();
  const christmasActive = isChristmasSpecialActive();
  const signUpLabel = driveSpecialBannerText(settings.language).signup;
  const [signUpOpen, setSignUpOpen] = useState(false);
  const [signUpReturnTo, setSignUpReturnTo] = useState("/drive");
  const reducedMotion = useReducedMotion();
  const snap = useSessionSelector((s) => ({
    kind: s.kind,
    status: s.status,
    profileId: s.profileId,
    auditionKmh: s.auditionKmh,
  }));
  const [query, setQuery] = useState("");
  const [collection, setCollection] = useState<DiscoveryCollection>("all");
  const recent = useRecentSounds();
  const [mood, setMood] = useState<SoundMood>("all");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [abB, setAbB] = useState(settings.profileId);
  const [holding, setHolding] = useState(false);
  const packRef = useRef<HTMLInputElement>(null);
  useEffect(() => () => getSession().stopCatalogPreview(), []);

  const selected = getProfile(
    snap.kind === "audition" && isLiveSessionStatus(snap.status)
      ? resolveVisibleProfileId(snap.profileId, isAdmin)
      : resolveVisibleProfileId(settings.profileId, isAdmin),
  );
  const detail = detailId ? getProfile(detailId) : null;
  const liveMini = isLiveSessionStatus(snap.status);

  const matchingProfiles = useMemo(
    () => searchProfiles(query, mood, isAdmin).filter((p) => p.category !== "Garage"),
    // customSounds length refreshes when Garage customs register into allProfiles()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional content gate
    [query, mood, settings.customSounds.length, isAdmin],
  );
  // Free users: everything they can drive first ("Free"), Drive+ sounds below with a lock.
  const canDrive = access.canDriveWithProfile;
  const profiles = useMemo(
    () => discoveryProfiles(collection, matchingProfiles, settings.favourites, recent, canDrive),
    [collection, matchingProfiles, settings.favourites, recent, canDrive],
  );
  const sections = useMemo(() => {
    if (collection !== "all")
      return profiles.length
        ? [{ section: t(settings.language, "discover." + collection), items: profiles }]
        : [];
    // Black Friday Special: music sounds on top, next to the named engine sounds.
    // Genres without their own profile show as purple pills (see specialGenres).
    const special: SoundProfile[] = specialActive
      ? driveSpecialPinned(profiles).pinned.filter((p) => !p.id.startsWith(GENRE_ITEM_PREFIX))
      : [];
    const xmas = christmasActive ? christmasSpecialPinned(profiles) : [];
    const specialIds = new Set([...special, ...xmas].map((p) => p.id));
    const specialSection = [
      ...(xmas.length ? [{ section: CHRISTMAS_SPECIAL_NAME as string, items: xmas }] : []),
      ...(special.length ? [{ section: specialName as string, items: special }] : []),
    ];
    const remaining = profiles.filter((p) => !specialIds.has(p.id));
    const free = remaining.filter((p) => canDrive(p.id));
    if (free.length === remaining.length)
      return [...specialSection, ...groupProfilesBySection(remaining)];
    const locked = remaining.filter((p) => !canDrive(p.id));
    const lockedMusic = locked.filter((p) => isMusicPackageProfileId(p.id));
    const lockedPlus = locked.filter((p) => !isMusicPackageProfileId(p.id));
    const rest = [
      ...groupProfilesBySection(lockedMusic).map((g) => ({
        ...g,
        section: `Drive the Music · ${g.section}`,
      })),
      ...groupProfilesBySection(lockedPlus).map((g) => ({
        ...g,
        section: `Drive+ · ${g.section}`,
      })),
    ];
    return [...specialSection, ...(free.length ? [{ section: "Free", items: free }] : []), ...rest];
  }, [
    profiles,
    canDrive,
    specialActive,
    specialName,
    christmasActive,
    collection,
    settings.language,
  ]);
  const specialGenres = useMemo(
    () =>
      specialActive
        ? driveSpecialPinned(profiles)
            .pinned.filter((p) => p.id.startsWith(GENRE_ITEM_PREFIX))
            .map((p) => driveSpecialGenreItem(p.id))
            .filter((g): g is NonNullable<typeof g> => Boolean(g))
        : [],
    [profiles, specialActive],
  );

  /** True when Sounds Listen / audition audio is already live. */
  const listeningLive =
    (snap.kind === "audition" || snap.kind === "demo" || snap.kind === "ab") &&
    (snap.status === "running" || snap.status === "starting" || snap.status === "suspended");

  function openMusicSignUp(profileId: string) {
    setSignUpReturnTo(`/drive?sound=${encodeURIComponent(profileId)}`);
    setSignUpOpen(true);
  }

  /** Signed-out visitors tapping a locked promoted sound get the Sign up dialog. */
  function signUpPromo(profileId: string): boolean {
    return (
      !isAuthenticated &&
      ((specialActive && isMusicPackageProfileId(profileId)) ||
        (christmasActive && isChristmasSpecialProfile(profileId)))
    );
  }

  function musicLockLabel(profileId: string): string {
    if (signUpPromo(profileId)) return signUpLabel;
    return isMusicPackageProfileId(profileId) ? "Drive the Music" : "Drive+";
  }

  /**
   * Put a Sound Profile into the sticky Listen section.
   * Preview-allowed ids may be selected for listening even when Drive+ is required to drive.
   * When audio is already live, switch the running engine immediately.
   */
  const select = (id: string, opts?: { closeDetail?: boolean; forDrive?: boolean }) => {
    const forDrive = opts?.forDrive ?? false;
    if (forDrive && !access.canDriveWithProfile(id)) return;
    if (!forDrive && !access.canPreviewProfile(id) && !access.canDriveWithProfile(id)) return;

    if (isAdminOnlyProfile(id) && !isAdmin) return;
    if (!access.canDriveWithProfile(id)) return;
    const profile = visibleProfileList(allProfiles(), isAdmin).find((p) => p.id === id);
    if (
      forDrive &&
      profile &&
      needsIntenseConfirm(profile, settings.volume, getProfileGain(settings, id))
    ) {
      setConfirmId(id);
      return;
    }

    getSession().stopCatalogPreview();
    update({ profileId: id });
    if (opts?.closeDetail !== false) setDetailId(null);

    // Keep Listen audio locked to the selection the user just made.
    if (listeningLive || snap.status === "running") {
      void getSession().listenProfile(id, snap.auditionKmh || 60);
    }
  };

  const preview = (profile: SoundProfile) => {
    if (!access.canPreviewProfile(profile.id) || (isAdminOnlyProfile(profile.id) && !isAdmin))
      return;
    const session = getSession();
    const current = session.snapshot();
    // Never switch a live drive, replay or capture into a catalog preview.
    if (isLiveSessionStatus(current.status) && current.kind !== "audition") return;
    const limit = access.previewDurationForProfile(profile.id);
    setDetailId(null);
    if (!access.canDriveWithProfile(profile.id) || limit !== null) {
      void session.previewCatalogProfile(
        profile.id,
        limit ?? 20,
        getTuning(settings, profile.id),
        getProfileGain(settings, profile.id),
      );
      return;
    }
    session.stopCatalogPreview();
    update({ profileId: profile.id });
    void session.listenProfile(profile.id, 60);
  };

  const toggleFavourite = (id: string) => {
    const has = settings.favourites.includes(id);
    update({
      favourites: has ? settings.favourites.filter((f) => f !== id) : [...settings.favourites, id],
    });
  };

  const onHoldStart = (profile: SoundProfile) => {
    setHolding(true);
    preview(profile);
    getSession().setDemo({ selector: "D", throttle: 0.85, accel: 0.7, regen: 0 });
  };
  const onHoldEnd = () => {
    setHolding(false);
    getSession().setDemo({ selector: "D", throttle: 0.15, accel: 0.2, regen: 0.2 });
  };

  return (
    <main className="min-h-screen pb-28">
      <div className="mx-auto w-full max-w-3xl px-6 pt-12 sm:px-10 sm:pt-16">
        <h1 className="text-3xl font-light">Choose your sound.</h1>
        <p className="mt-3 max-w-xl text-sm text-muted-foreground">
          Pick a mood, then Listen. Everything uses the same Motion.
        </p>

        <div className="mt-5 flex flex-wrap gap-3">
          <Link
            to="/explore"
            className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-xs hover:bg-secondary"
          >
            {t(settings.language, "discover.experiences")}
          </Link>
          <Link
            to="/studio"
            className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-xs hover:bg-secondary"
          >
            {t(settings.language, "discover.studio")}
          </Link>
        </div>

        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search sounds"
          aria-label="Search sounds"
          className="mt-6 h-12 w-full border-b border-border bg-transparent text-sm outline-none focus:border-foreground"
        />

        <div className="mt-5 flex gap-2 overflow-x-auto pb-1">
          {SOUND_MOODS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMood(m.id)}
              aria-pressed={mood === m.id}
              className={`h-11 shrink-0 rounded-full border px-3 text-[10px] tracking-[0.14em] uppercase ${
                mood === m.id
                  ? "border-foreground bg-secondary"
                  : "border-border text-muted-foreground"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Sound collections">
          {(["all", "favorites", "recent", "recommended", "updated"] as const).map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={collection === id}
              onClick={() => setCollection(id)}
              className={`min-h-11 rounded-full border px-4 text-xs ${collection === id ? "border-foreground bg-secondary text-foreground" : "border-border text-muted-foreground hover:text-foreground"}`}
            >
              {t(settings.language, "discover." + id)}
            </button>
          ))}
        </div>
        {collection === "recent" && recent.length > 0 ? (
          <button
            type="button"
            onClick={clearRecentSounds}
            className="mt-2 min-h-11 text-xs text-muted-foreground underline underline-offset-4"
          >
            {t(settings.language, "discover.clearHistory")}
          </button>
        ) : null}

        <section
          className={`sticky z-30 mt-6 border border-border bg-background/95 p-5 shadow-[0_8px_24px_rgba(0,0,0,0.35)] backdrop-blur-md sm:p-6 ${chromeStickyTopClass(liveMini)}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-4">
              <ElcamosoMark
                intensity={1}
                waveResponse={selected.voice.waveResponse}
                reducedMotion={reducedMotion}
                className="h-7 w-auto shrink-0"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-light">{selected.name}</p>
                {getSession().isCatalogPreviewActive() ? (
                  <p
                    data-testid="catalog-preview-notice"
                    className="mt-1 text-xs text-muted-foreground"
                  >
                    {t(settings.language, "discover.parkedPreview")}
                  </p>
                ) : null}
                <p className="mt-1 text-[10px] tracking-[0.18em] text-muted-foreground uppercase">
                  {selected.traits.join(" · ")}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  if (listeningLive && snap.profileId === selected.id) {
                    getSession().stop();
                    return;
                  }
                  preview(selected);
                }}
                className="h-11 rounded-full border border-border px-5 text-[11px] tracking-[0.2em] uppercase hover:bg-secondary"
              >
                {listeningLive && snap.profileId === selected.id ? "Stop" : "Listen"}
              </button>
              <Link
                to="/drive"
                className="inline-flex h-11 items-center rounded-full bg-primary px-6 text-[11px] tracking-[0.2em] text-primary-foreground uppercase"
              >
                Start Drive
              </Link>
            </div>
          </div>
        </section>

        <div className="mt-10 space-y-12">
          {sections.map(({ section, items }) => (
            <section
              key={section}
              data-testid={
                section === CHRISTMAS_SPECIAL_NAME
                  ? "sounds-christmas-section"
                  : section === specialName
                    ? "sounds-special-section"
                    : undefined
              }
              className={
                section === specialName || section === CHRISTMAS_SPECIAL_NAME
                  ? "rounded-sm border-l-2 pl-4"
                  : undefined
              }
              style={
                section === CHRISTMAS_SPECIAL_NAME
                  ? {
                      borderColor: CHRISTMAS_RED,
                      background: `linear-gradient(90deg, ${CHRISTMAS_RED}1f, transparent)`,
                    }
                  : section === specialName
                    ? {
                        borderColor: DRIVE_SPECIAL_PURPLE,
                        background: `linear-gradient(90deg, ${DRIVE_SPECIAL_PURPLE}14, transparent)`,
                      }
                    : undefined
              }
            >
              <h2
                className={`text-[11px] tracking-[0.28em] uppercase ${
                  section === specialName || section === CHRISTMAS_SPECIAL_NAME
                    ? "font-semibold"
                    : "text-muted-foreground"
                }`}
                style={
                  section === CHRISTMAS_SPECIAL_NAME
                    ? { color: CHRISTMAS_RED_TEXT }
                    : section === specialName
                      ? { color: DRIVE_SPECIAL_PURPLE }
                      : undefined
                }
              >
                {section}
              </h2>
              {section === CHRISTMAS_SPECIAL_NAME ? (
                <p
                  data-testid="christmas-hint"
                  className="mt-2 text-xs"
                  style={{ color: CHRISTMAS_RED_TEXT }}
                >
                  {christmasSoundsHint(settings.language, isAuthenticated)}
                </p>
              ) : null}
              {section === specialName ? (
                <p
                  data-testid="special-hint"
                  className="mt-2 text-xs"
                  style={{ color: DRIVE_SPECIAL_PURPLE }}
                >
                  {isAuthenticated ? (
                    driveSpecialSoundsHint(settings.language, true)
                  ) : (
                    <button
                      type="button"
                      className="underline"
                      onClick={() => openMusicSignUp("fusion-midnight-boost")}
                    >
                      {driveSpecialSoundsHint(settings.language, false)}
                    </button>
                  )}
                </p>
              ) : null}
              {section === specialName && specialGenres.length ? (
                <div
                  data-testid="special-genres"
                  className="mt-4 flex flex-wrap gap-2"
                  role="group"
                  aria-label="Drive the Music genres"
                >
                  {specialGenres.map((g) => {
                    const locked = !access.canDriveWithProfile(g.profileId);
                    return (
                      <button
                        key={g.id}
                        type="button"
                        data-testid={`special-genre-${g.genreId}`}
                        data-locked={locked ? "true" : undefined}
                        onClick={() => {
                          if (locked) {
                            if (!isAuthenticated && specialActive) {
                              if (!g.signature) setGenreChoice(g.genreId);
                              openMusicSignUp(g.profileId);
                              return;
                            }
                            window.location.href = "/pricing#drive-music";
                            return;
                          }
                          if (!g.signature) setGenreChoice(g.genreId);
                          select(g.profileId);
                        }}
                        className="inline-flex h-11 items-center gap-2 rounded-full border px-5 text-[11px] tracking-[0.18em] uppercase"
                        style={{ borderColor: `${DRIVE_SPECIAL_PURPLE}99` }}
                      >
                        {g.name}
                        {locked ? (
                          <SoundProfileAccessIndicator
                            label={
                              !isAuthenticated && specialActive ? signUpLabel : "Drive the Music"
                            }
                          />
                        ) : (
                          <span
                            className="rounded-full px-1.5 py-0.5 text-[8px] font-semibold tracking-[0.12em] text-white"
                            style={{ background: DRIVE_SPECIAL_PURPLE }}
                          >
                            {DRIVE_SPECIAL_BADGE}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : null}
              <ul className="mt-4 divide-y divide-border border-y border-border">
                {items.map((profile) => {
                  const starred = settings.favourites.includes(profile.id);
                  const lockedForDrive = !access.canDriveWithProfile(profile.id);
                  const isSelected = settings.profileId === profile.id;
                  const isPlaying =
                    listeningLive && snap.profileId === profile.id && snap.status === "running";
                  return (
                    <li
                      key={profile.id}
                      className={`flex items-center justify-between gap-3 py-5 ${
                        isSelected ? "bg-secondary/40" : ""
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (lockedForDrive && signUpPromo(profile.id)) {
                            trackMonetizationEvent("premium_feature_clicked", {
                              source: "sounds",
                              plan: "free",
                              context: "locked_sound",
                            });
                            openMusicSignUp(profile.id);
                            return;
                          }
                          if (lockedForDrive) {
                            trackMonetizationEvent("premium_feature_clicked", {
                              source: "sounds",
                              plan: "free",
                              context: "locked_sound",
                            });
                          }
                          // Select into Listen first, then open details.
                          select(profile.id, { closeDetail: false });
                          setDetailId(profile.id);
                        }}
                        aria-pressed={isSelected}
                        className="min-w-0 flex-1 text-left"
                      >
                        <span className="flex items-baseline gap-2">
                          <span className="text-xl font-light">{profile.name}</span>
                          {lockedForDrive ? (
                            <SoundProfileAccessIndicator label={musicLockLabel(profile.id)} />
                          ) : null}
                        </span>
                        <span className="mt-2 block text-xs tracking-[0.18em] text-muted-foreground uppercase">
                          {profile.traits.join(" · ")}
                          {starred ? (
                            <>
                              <UiIcon
                                icon={Star}
                                className="ml-1 inline-block size-3 fill-current align-[-2px]"
                              />
                              <span className="sr-only"> · Favorited</span>
                            </>
                          ) : null}
                          {isPlaying ? " · Listening" : isSelected ? " · Selected" : ""}
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label={starred ? `Unstar ${profile.name}` : `Star ${profile.name}`}
                        aria-pressed={starred}
                        onClick={() => toggleFavourite(profile.id)}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border hover:bg-secondary"
                      >
                        <UiIcon icon={Star} className={starred ? "fill-current" : "fill-none"} />
                      </button>
                      <button
                        type="button"
                        disabled={!access.canPreviewProfile(profile.id)}
                        aria-label={`Preview ${profile.name}`}
                        onClick={() => (isPlaying ? void getSession().stop() : preview(profile))}
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border text-sm hover:bg-secondary ${
                          isPlaying
                            ? "border-foreground bg-foreground text-background"
                            : "border-border"
                        }`}
                      >
                        <UiIcon icon={Play} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>

        {!sections.length ? (
          <p className="mt-10 text-sm text-muted-foreground">
            {query || mood !== "all"
              ? t(settings.language, "discover.noMatch")
              : collection === "favorites"
                ? t(settings.language, "discover.emptyFavorites")
                : collection === "recent"
                  ? t(settings.language, "discover.emptyRecent")
                  : t(settings.language, "discover.noMatch")}
          </p>
        ) : null}

        <details className="mt-12 border-y border-border py-3">
          <summary className="flex min-h-12 cursor-pointer items-center text-sm font-light">
            {t(settings.language, "discover.findOptional")}
          </summary>
          <FindSoundPanel className="mt-4" onSelect={(id) => preview(getProfile(id))} />
        </details>

        <Accordion type="single" collapsible className="mt-16 border-t border-border">
          <AccordionItem value="advanced" className="border-border">
            <AccordionTrigger className="py-6 hover:no-underline">
              <span className="text-base font-light tracking-normal normal-case">Advanced</span>
            </AccordionTrigger>
            <AccordionContent className="space-y-10 pb-8">
              <div>
                <p className="text-sm text-muted-foreground">Compare two Sound Profiles.</p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <select
                    aria-label="Sound Profile A"
                    value={settings.profileId}
                    onChange={(e) => update({ profileId: e.target.value })}
                    className="h-11 border border-border bg-background px-3 text-sm"
                  >
                    {visibleProfileList(allProfiles(), isAdmin)
                      .filter((p) => access.canDriveWithProfile(p.id))
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                  <select
                    aria-label="Sound Profile B"
                    value={abB}
                    onChange={(e) => setAbB(e.target.value)}
                    className="h-11 border border-border bg-background px-3 text-sm"
                  >
                    {visibleProfileList(allProfiles(), isAdmin)
                      .filter((p) => access.canDriveWithProfile(p.id))
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    disabled={
                      !access.canDriveWithProfile(settings.profileId) ||
                      !access.canDriveWithProfile(abB)
                    }
                    onClick={() => {
                      if (
                        access.canDriveWithProfile(settings.profileId) &&
                        access.canDriveWithProfile(abB)
                      ) {
                        void getSession().startAb(settings.profileId, abB);
                      }
                    }}
                    className="h-11 rounded-full border border-border px-5 text-[11px] tracking-[0.16em] uppercase"
                  >
                    Start A / B
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => exportSoundPack()}
                  className="h-11 rounded-full border border-border px-5 text-[11px] tracking-[0.16em] uppercase"
                >
                  Export pack
                </button>
                <button
                  type="button"
                  onClick={() => packRef.current?.click()}
                  className="h-11 rounded-full border border-border px-5 text-[11px] tracking-[0.16em] uppercase"
                >
                  Import pack
                </button>
                <input
                  ref={packRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void importSoundPack(file);
                    e.target.value = "";
                  }}
                />
              </div>
              <AuditionPanel profileId={settings.profileId} />
            </AccordionContent>
          </AccordionItem>
        </Accordion>

        <div className="mt-12">
          <Link
            to="/studio"
            className="inline-flex h-12 items-center rounded-full border border-border px-8 text-[11px] tracking-[0.22em] uppercase hover:bg-secondary"
          >
            Open Studio
          </Link>
        </div>
      </div>

      {detail ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-background/80 sm:items-center">
          <div className="w-full max-w-md border border-border bg-background p-8 sm:mx-6">
            <p className="flex items-baseline gap-2 text-2xl font-light">
              {detail.name}
              {!access.canDriveWithProfile(detail.id) ? <SoundProfileAccessIndicator /> : null}
            </p>
            <p className="mt-3 text-xs tracking-[0.18em] text-muted-foreground uppercase">
              {detail.traits.join(" · ")}
            </p>
            <p className="mt-6 text-sm text-muted-foreground">{detail.description}</p>
            {!access.canDriveWithProfile(detail.id) ? (
              <div className="mt-6">
                <UpgradePrompt
                  context="locked_sound"
                  title={`${detail.name} · full drive`}
                  variant="compact"
                />
              </div>
            ) : null}
            <button
              type="button"
              onPointerDown={() => onHoldStart(detail)}
              onPointerUp={onHoldEnd}
              onPointerLeave={onHoldEnd}
              onPointerCancel={onHoldEnd}
              className="mt-8 h-14 w-full touch-none rounded-full border border-foreground bg-foreground text-[11px] tracking-[0.2em] text-background uppercase"
            >
              {holding ? "…" : previewVerb(detail)}
            </button>
            <div className="mt-6 flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => toggleFavourite(detail.id)}
                aria-pressed={settings.favourites.includes(detail.id)}
                className="inline-flex h-11 items-center gap-2 text-sm"
                aria-label={
                  settings.favourites.includes(detail.id)
                    ? `Unstar ${detail.name}`
                    : `Star ${detail.name}`
                }
              >
                <UiIcon
                  icon={Star}
                  className={settings.favourites.includes(detail.id) ? "fill-current" : "fill-none"}
                />
                {settings.favourites.includes(detail.id) ? "Favorited" : "Favorite"}
              </button>
              {access.canDriveWithProfile(detail.id) ? (
                <button
                  type="button"
                  onClick={() => select(detail.id, { forDrive: true, closeDetail: true })}
                  className="h-11 rounded-full bg-primary px-6 text-[11px] tracking-[0.2em] text-primary-foreground uppercase"
                >
                  Use Sound
                </button>
              ) : (
                <Link
                  to="/pricing"
                  hash={isMusicPackageProfileId(detail.id) ? "drive-music" : "drive-plus"}
                  className="inline-flex h-11 items-center rounded-full bg-primary px-6 text-[11px] tracking-[0.2em] text-primary-foreground uppercase"
                >
                  {isMusicPackageProfileId(detail.id)
                    ? t(settings.language, "sounds.getMusic")
                    : t(settings.language, "sounds.getDrivePlus")}
                </Link>
              )}
            </div>
            <button
              type="button"
              onClick={() => setDetailId(null)}
              className="mt-6 w-full text-[11px] tracking-[0.2em] text-muted-foreground uppercase"
            >
              Close
            </button>
          </div>
        </div>
      ) : null}

      {confirmId ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 px-6">
          <div className="max-w-sm border border-border bg-background p-8 text-center">
            <p className="text-lg font-light">{t(settings.language, "intense.confirm")}</p>
            <div className="mt-8 flex justify-center gap-4">
              <button
                type="button"
                className="h-11 rounded-full bg-primary px-6 text-[11px] tracking-[0.2em] text-primary-foreground uppercase"
                onClick={() => {
                  const id = confirmId;
                  setConfirmId(null);
                  getSession().stopCatalogPreview();
                  update({ profileId: id });
                  setDetailId(null);
                  if (listeningLive || snap.status === "running") {
                    void getSession().listenProfile(id, snap.auditionKmh || 60);
                  }
                }}
              >
                Continue
              </button>
              <button
                type="button"
                className="h-11 text-[11px] tracking-[0.2em] uppercase"
                onClick={() => setConfirmId(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
      <AccountSignInDialog
        open={signUpOpen}
        onOpenChange={setSignUpOpen}
        returnTo={signUpReturnTo}
        title={signUpLabel}
        description={driveSpecialSignUpDescription(settings.language)}
      />
    </main>
  );
}
