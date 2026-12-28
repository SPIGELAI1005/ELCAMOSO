"use client";

import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronDown, Ghost, TreePine } from "lucide-react";
import { UiIcon } from "@/components/ui/ui-icon";
import { useId, useMemo, useState, type SyntheticEvent } from "react";

import { AccountSignInDialog } from "@/components/AccountSignInDialog";
import { PremiumBadge } from "@/components/premium/PremiumBadge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { getSession } from "@/lib/drive/session";
import { getProfileGain, getTuning } from "@/lib/drive/settings";
import { useSettings } from "@/lib/drive/useSettings";
import { useAccount } from "@/lib/account/AccountProvider";
import { useFeatureAccess } from "@/lib/entitlements/selectors";
import {
  DRIVE_PLUS_LOCKED_MESSAGE,
  isSoundTierGateActive,
  SOUND_TIER_GATE_LABEL,
} from "@/lib/sound/profile-access-config";
import { t, type Locale } from "@/lib/i18n";
import {
  PROFILE_CATEGORIES,
  SOUND_PROFILES,
  type ProfileCategory,
  type SoundProfile,
} from "@/lib/sound/profiles";
import { visibleProfileList } from "@/lib/sound/admin-only-profiles";
import { useSessionSelector } from "@/lib/store/session-store";
import { cn } from "@/lib/utils";
import { HALLOWEEN_ORANGE, HALLOWEEN_TAG, halloweenPinned } from "@/lib/halloween/halloween";
import {
  DRIVE_SPECIAL_BADGE,
  DRIVE_SPECIAL_PURPLE,
  type DriveSpecialName,
  driveSpecialBannerText,
  driveSpecialName,
  driveSpecialSignUpDescription,
  isDriveSpecialActive,
} from "@/lib/billing/drive-special";
import { isMusicPackageProfileId } from "@/lib/entitlements/plans";
import {
  driveSpecialPinned,
  filterMenuGroups,
  packageForProfile,
  pricingHrefForProfile,
  profileIdForMenuItem,
} from "@/lib/sound/sound-menu-search";
import { driveSpecialGenreItem } from "@/lib/billing/drive-special-genres";
import {
  CHRISTMAS_RED,
  CHRISTMAS_RED_TEXT,
  CHRISTMAS_SPECIAL_NAME,
  christmasSoundsHint,
  christmasSpecialPinned,
  isChristmasSpecialActive,
  isChristmasSpecialProfile,
} from "@/lib/billing/christmas-special";
import { getGenreChoice, setGenreChoice } from "@/lib/symphony/adaptive/genre-store";

type MenuGroup = {
  category:
    ProfileCategory | typeof HALLOWEEN_TAG | DriveSpecialName | typeof CHRISTMAS_SPECIAL_NAME;
  profiles: SoundProfile[];
  halloween?: boolean;
  special?: boolean;
  /** Christmas Special: the three promoted sounds, pinned first in red. */
  christmas?: boolean;
};

/**
 * Black Friday Special: music + the named engine sounds pinned first.
 * Halloween profiles pinned next (only inside the window), then the normal categories.
 */
export function profilesByCategory(now?: number, isAdmin = false): MenuGroup[] {
  const catalog = visibleProfileList(SOUND_PROFILES, isAdmin);
  const special = isDriveSpecialActive(now) ? driveSpecialPinned(catalog) : null;
  const afterSpecial = special ? special.rest : catalog;
  const xmas = isChristmasSpecialActive(now) ? christmasSpecialPinned(afterSpecial) : [];
  const xmasIds = new Set(xmas.map((p) => p.id));
  const base = xmas.length ? afterSpecial.filter((p) => !xmasIds.has(p.id)) : afterSpecial;
  const { pinned, rest } = halloweenPinned(base, now);
  const groups: MenuGroup[] = PROFILE_CATEGORIES.map((category) => ({
    category,
    profiles: rest.filter((p) => p.category === category),
  })).filter((group) => group.profiles.length > 0);
  const head: MenuGroup[] = [];
  if (xmas.length) head.push({ category: CHRISTMAS_SPECIAL_NAME, profiles: xmas, christmas: true });
  if (special?.pinned.length)
    head.push({ category: driveSpecialName(now), profiles: special.pinned, special: true });
  if (pinned.length) head.push({ category: HALLOWEEN_TAG, profiles: pinned, halloween: true });
  return [...head, ...groups];
}

function closeOtherNavGroups(except?: Element | null) {
  document.querySelectorAll("details[data-nav-group]").forEach((node) => {
    if (except && node === except) return;
    (node as HTMLDetailsElement).open = false;
  });
}

export interface HeaderSoundsMenuProps {
  language: Locale;
  /** Desktop primary nav, compact mobile header chip, or mobile sheet accordion. */
  variant?: "nav" | "compact" | "sheet";
  onNavigate?: () => void;
  className?: string;
}

/**
 * Red header shortcut: pick any Sound Profile allowed by the current plan
 * (every profile is free until the Drive+ gate date in profile-access-config).
 */
export function HeaderSoundsMenu({
  language,
  variant = "nav",
  onNavigate,
  className,
}: HeaderSoundsMenuProps) {
  const { settings, update } = useSettings();
  const navigate = useNavigate();
  const { canDriveWithProfile, canPreviewProfile, previewDurationForProfile } = useFeatureAccess();
  const sessionStatus = useSessionSelector((snap) => snap.status);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const popupId = useId();
  function handleDropdownToggle(event: SyntheticEvent<HTMLDetailsElement>) {
    const open = event.currentTarget.open;
    setDropdownOpen(open);
    if (open) closeOtherNavGroups(event.currentTarget);
    else {
      setQuery("");
      setUpsellFor(null);
    }
  }
  const { isAuthenticated, isAdmin } = useAccount();
  const gateActive = isSoundTierGateActive();
  const [upsellFor, setUpsellFor] = useState<string | null>(null);
  const allGroups = useMemo(() => profilesByCategory(undefined, isAdmin), [isAdmin]);
  const [query, setQuery] = useState("");
  const groups = useMemo(() => filterMenuGroups(allGroups, query), [allGroups, query]);
  const specialActive = isDriveSpecialActive();
  const christmasActive = isChristmasSpecialActive();
  /** Signed-out visitors tapping a locked promoted sound get the Sign up dialog. */
  const signUpPromo = (id: string) =>
    !isAuthenticated &&
    ((specialActive && isMusicPackageProfileId(id)) ||
      (christmasActive && isChristmasSpecialProfile(id)));
  const [signUpOpen, setSignUpOpen] = useState(false);
  const [signUpReturnTo, setSignUpReturnTo] = useState("/drive");
  const signUpLabel = driveSpecialBannerText(language).signup;

  /** Locked Drive the Music (signed-out, Black Friday): same Sign up dialog as the banner. */
  function openMusicSignUp(id: string) {
    closeOtherNavGroups();
    setSheetOpen(false);
    onNavigate?.();
    setSignUpReturnTo(`/drive?sound=${encodeURIComponent(id)}`);
    setSignUpOpen(true);
  }

  /** Locked sound tap: Sign up for music during the special, else its package on pricing. */
  function goToPackage(id: string) {
    if (getSession().snapshot().safetyMode) return;
    if (signUpPromo(id)) {
      openMusicSignUp(id);
      return;
    }
    closeOtherNavGroups();
    setSheetOpen(false);
    onNavigate?.();
    window.location.href = pricingHrefForProfile(id);
  }
  function canSelect(id: string) {
    return canDriveWithProfile(id) || canPreviewProfile(id);
  }

  function selectProfile(id: string, opts?: { preview?: boolean }) {
    if (getSession().snapshot().safetyMode || !canSelect(id)) return;
    if (!opts?.preview && !canDriveWithProfile(id)) {
      setUpsellFor(id);
      return;
    }
    setUpsellFor(null);
    if (opts?.preview && !canDriveWithProfile(id)) {
      const session = getSession();
      const snap = session.snapshot();
      if (snap.kind !== "idle" && snap.kind !== "audition") return;
      void session.previewCatalogProfile(
        id,
        previewDurationForProfile(id) ?? 20,
        getTuning(settings, id),
        getProfileGain(settings, id),
      );
      closeOtherNavGroups();
      setSheetOpen(false);
      onNavigate?.();
      void navigate({ to: "/sounds" });
      return;
    }
    getSession().stopCatalogPreview();
    update({ profileId: id });
    if (sessionStatus === "running" || sessionStatus === "starting") {
      const snap = getSession().snapshot();
      void getSession().listenProfile(id, snap.auditionKmh || 60);
    }
    closeOtherNavGroups();
    setSheetOpen(false);
    onNavigate?.();
    void navigate({ to: "/drive" });
  }

  const signUpDialog = (
    <AccountSignInDialog
      open={signUpOpen}
      onOpenChange={setSignUpOpen}
      returnTo={signUpReturnTo}
      title={signUpLabel}
      description={driveSpecialSignUpDescription(language)}
    />
  );

  const triggerLabel = t(language, "nav.sounds");
  const activeId = settings.profileId;

  const upsellProfile = upsellFor ? SOUND_PROFILES.find((p) => p.id === upsellFor) : undefined;
  const upsellPanel = upsellProfile ? (
    <div
      data-testid="sound-upsell"
      className="mx-2 mb-2 rounded-sm border border-border/70 bg-secondary/40 px-3 py-2.5 text-xs"
    >
      <p className="text-foreground">
        {upsellProfile.name}:{" "}
        {packageForProfile(upsellProfile.id) === "drive_music"
          ? !isAuthenticated && specialActive
            ? t(language, "sounds.loginToUnlock")
            : "Drive the Music"
          : signUpPromo(upsellProfile.id)
            ? t(language, "sounds.loginToUnlock")
            : DRIVE_PLUS_LOCKED_MESSAGE}
      </p>
      <p className="mt-0.5 text-muted-foreground">
        {isAuthenticated
          ? packageForProfile(upsellProfile.id) === "drive_music"
            ? "Get Drive the Music to drive with every music sound."
            : "Upgrade to Drive+ to drive with every sound."
          : "Sign in to use Drive+ or sounds granted to your account."}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {isAuthenticated ? (
          <Link
            to="/pricing"
            hash={
              packageForProfile(upsellProfile.id) === "drive_music" ? "drive-music" : "drive-plus"
            }
            onClick={() => {
              closeOtherNavGroups();
              setSheetOpen(false);
              onNavigate?.();
            }}
            className="rounded-sm bg-foreground px-2.5 py-1 text-[10px] tracking-[0.14em] text-background uppercase"
          >
            {packageForProfile(upsellProfile.id) === "drive_music"
              ? t(language, "sounds.getMusic")
              : t(language, "sounds.getDrivePlus")}
          </Link>
        ) : signUpPromo(upsellProfile.id) ? (
          <button
            type="button"
            onClick={() => openMusicSignUp(upsellProfile.id)}
            className="rounded-sm bg-foreground px-2.5 py-1 text-[10px] tracking-[0.14em] text-background uppercase"
          >
            {signUpLabel}
          </button>
        ) : (
          <a
            href="/auth/account/google/start"
            className="rounded-sm bg-foreground px-2.5 py-1 text-[10px] tracking-[0.14em] text-background uppercase"
          >
            Sign in
          </a>
        )}
        <button
          type="button"
          onClick={() => selectProfile(upsellProfile.id, { preview: true })}
          className="rounded-sm border border-border px-2.5 py-1 text-[10px] tracking-[0.14em] text-muted-foreground uppercase"
        >
          Preview
        </button>
      </div>
    </div>
  ) : null;

  // The global shortcut should not build the whole catalogue until actually opened.
  const profileList =
    sheetOpen || dropdownOpen ? (
      <div className="min-h-0 max-h-[min(70vh,28rem)] overflow-y-auto overscroll-contain">
        {!gateActive ? (
          <p
            data-testid="sound-free-until"
            className="px-3 pt-1.5 pb-0.5 text-[10px] text-muted-foreground/80"
          >
            All sounds free until {SOUND_TIER_GATE_LABEL}
          </p>
        ) : null}
        <div className="sticky top-0 z-10 bg-background/95 px-2 pt-1 pb-1.5">
          <input
            type="search"
            data-testid="sounds-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(language, "sounds.search")}
            aria-label={t(language, "sounds.search")}
            autoComplete="off"
            enterKeyHint="search"
            className="h-11 w-full rounded-sm border border-border bg-background px-3 text-sm outline-none focus:border-foreground"
          />
        </div>
        {upsellPanel}
        {!groups.length ? (
          <p data-testid="sounds-no-match" className="px-3 py-4 text-sm text-muted-foreground">
            {t(language, "sounds.noMatch")}
          </p>
        ) : null}
        {groups.map(({ category, profiles, halloween, special, christmas }) => (
          <div
            key={category}
            className={cn(
              "mb-1",
              (halloween || special || christmas) && "mb-2 rounded-sm border pb-1",
            )}
            style={
              christmas
                ? { borderColor: `${CHRISTMAS_RED}99`, background: `${CHRISTMAS_RED}1f` }
                : halloween
                  ? { borderColor: `${HALLOWEEN_ORANGE}66`, background: `${HALLOWEEN_ORANGE}12` }
                  : special
                    ? {
                        borderColor: `${DRIVE_SPECIAL_PURPLE}66`,
                        background: `${DRIVE_SPECIAL_PURPLE}14`,
                      }
                    : undefined
            }
            data-testid={
              christmas
                ? "sounds-christmas-group"
                : halloween
                  ? "sounds-halloween-group"
                  : special
                    ? "sounds-special-group"
                    : undefined
            }
          >
            <p
              className={cn(
                "px-3 py-1.5 text-[9px] tracking-[0.22em] uppercase",
                halloween || special || christmas ? "font-semibold" : "text-muted-foreground/70",
              )}
              style={
                christmas
                  ? { color: CHRISTMAS_RED_TEXT }
                  : halloween
                    ? { color: HALLOWEEN_ORANGE }
                    : special
                      ? { color: DRIVE_SPECIAL_PURPLE }
                      : undefined
              }
            >
              {category}
            </p>
            {christmas && !isAuthenticated ? (
              <p
                data-testid="sounds-christmas-login-hint"
                className="px-3 pb-1.5 text-[10px] text-white/80"
              >
                {christmasSoundsHint(language, false)}
              </p>
            ) : null}
            {special && !isAuthenticated ? (
              <p
                data-testid="sounds-special-login-hint"
                className="px-3 pb-1.5 text-[10px] text-[#e53935]"
              >
                {t(language, "sounds.loginToUnlock")}: Drive the Music
              </p>
            ) : null}
            {profiles.map((profile) => {
              const realId = profileIdForMenuItem(profile.id);
              const genreItem = driveSpecialGenreItem(profile.id);
              const locked = !canDriveWithProfile(realId);
              const selectable = canSelect(realId);
              const active = genreItem
                ? realId === activeId &&
                  (genreItem.signature || getGenreChoice() === genreItem.genreId)
                : profile.id === activeId;
              return (
                <button
                  key={profile.id}
                  type="button"
                  role="menuitem"
                  data-testid={`sound-item-${profile.id}`}
                  data-locked={locked ? "true" : undefined}
                  onClick={() => {
                    if (getSession().snapshot().safetyMode) return;
                    if (locked) return goToPackage(realId);
                    if (genreItem && !genreItem.signature) setGenreChoice(genreItem.genreId);
                    selectProfile(realId);
                  }}
                  className={cn(
                    "flex min-h-11 w-full items-center justify-between gap-2 rounded-sm px-3 py-2.5 text-left text-xs tracking-[0.08em] transition-colors",
                    active
                      ? "bg-foreground text-background"
                      : selectable
                        ? "text-foreground hover:bg-secondary"
                        : "text-muted-foreground/70 hover:bg-secondary",
                    locked && selectable && !active ? "text-muted-foreground" : null,
                  )}
                >
                  <span className="min-w-0 truncate normal-case tracking-normal">
                    {profile.name}
                  </span>
                  {halloween && !locked ? (
                    <span
                      className="inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[8px] font-semibold tracking-[0.12em] text-black uppercase"
                      style={{ background: HALLOWEEN_ORANGE }}
                    >
                      <UiIcon icon={Ghost} className="size-2.5" /> Special
                    </span>
                  ) : null}
                  {christmas && !locked ? (
                    <span
                      className="inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[8px] font-semibold tracking-[0.12em] text-white uppercase"
                      style={{ background: CHRISTMAS_RED }}
                    >
                      <UiIcon icon={TreePine} className="size-2.5" /> Special
                    </span>
                  ) : null}
                  {special && !locked ? (
                    <span
                      className="shrink-0 rounded-full px-1.5 py-0.5 text-[8px] font-semibold tracking-[0.12em] text-white uppercase"
                      style={{ background: DRIVE_SPECIAL_PURPLE }}
                    >
                      {DRIVE_SPECIAL_BADGE}
                    </span>
                  ) : null}
                  {locked ? (
                    <PremiumBadge
                      className="shrink-0"
                      label={
                        packageForProfile(realId) === "drive_music"
                          ? !isAuthenticated && specialActive
                            ? signUpLabel
                            : "Drive the Music"
                          : signUpPromo(realId)
                            ? signUpLabel
                            : "Drive+"
                      }
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    ) : null;

  const footerLinks = (
    <div className="mt-1 shrink-0 space-y-0.5 border-t border-border/60 pt-1.5">
      <Link
        to="/sounds"
        role="menuitem"
        onClick={() => {
          closeOtherNavGroups();
          setSheetOpen(false);
          onNavigate?.();
        }}
        className="block rounded-sm px-3 py-2.5 text-xs tracking-[0.14em] text-muted-foreground uppercase transition-colors hover:bg-secondary hover:text-foreground"
      >
        {t(language, "nav.browseSounds")}
      </Link>
      <Link
        to="/studio"
        role="menuitem"
        onClick={() => {
          closeOtherNavGroups();
          setSheetOpen(false);
          onNavigate?.();
        }}
        className="block rounded-sm px-3 py-2.5 text-xs tracking-[0.14em] text-muted-foreground uppercase transition-colors hover:bg-secondary hover:text-foreground"
      >
        {t(language, "nav.studio")}
      </Link>
      <Link
        to="/garage"
        role="menuitem"
        onClick={() => {
          closeOtherNavGroups();
          setSheetOpen(false);
          onNavigate?.();
        }}
        className="block rounded-sm px-3 py-2.5 text-xs tracking-[0.14em] text-muted-foreground uppercase transition-colors hover:bg-secondary hover:text-foreground"
      >
        {t(language, "nav.garage")}
      </Link>
    </div>
  );

  if (variant === "sheet") {
    return (
      <>
        <Collapsible open={sheetOpen} onOpenChange={setSheetOpen} className={className}>
          <CollapsibleTrigger
            className={cn(
              "flex w-full items-center justify-between px-4 py-4 text-left text-sm tracking-[0.2em] uppercase outline-none",
              "text-[#e53935] transition-colors hover:text-foreground",
              sheetOpen && "text-foreground",
            )}
          >
            <span>{triggerLabel}</span>
            <ChevronDown
              className={cn(
                "h-4 w-4 opacity-70 transition-transform duration-200",
                sheetOpen && "rotate-180",
              )}
              aria-hidden="true"
            />
          </CollapsibleTrigger>
          <CollapsibleContent className="border-l border-border/50 ml-4 pr-2 pb-2">
            {profileList}
            {footerLinks}
          </CollapsibleContent>
        </Collapsible>
        {signUpDialog}
      </>
    );
  }

  if (variant === "compact") {
    return (
      <>
        <details
          data-nav-group="sounds-picker"
          className={cn("group/nav relative", className)}
          onToggle={handleDropdownToggle}
        >
          <summary
            className={cn(
              "inline-flex h-12 cursor-pointer list-none items-center gap-0.5 px-2 text-xs tracking-[0.14em] uppercase outline-none",
              "[&::-webkit-details-marker]:hidden",
              "text-[#e53935] transition-colors hover:text-foreground group-open/nav:text-foreground",
            )}
            aria-label={triggerLabel}
            data-testid="sounds-menu-trigger"
            tabIndex={0}
            aria-controls={popupId}
          >
            {triggerLabel}
            <ChevronDown
              className="h-3.5 w-3.5 opacity-70 transition-transform duration-200 group-open/nav:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <div
            id={popupId}
            role="menu"
            className="absolute top-full left-1/2 z-[60] mt-1 flex max-h-[calc(100vh-5rem)] w-[min(calc(100vw-1.5rem),18rem)] -translate-x-1/2 flex-col overflow-hidden border border-border/70 bg-background/95 p-1.5 shadow-lg backdrop-blur-md"
          >
            {profileList}
            {footerLinks}
          </div>
        </details>
        {signUpDialog}
      </>
    );
  }

  return (
    <>
      <details
        data-nav-group="sounds-picker"
        className={cn("group/nav relative", className)}
        onToggle={handleDropdownToggle}
      >
        <summary
          className={cn(
            "inline-flex min-h-12 cursor-pointer list-none items-center gap-1 px-1.5 text-xs tracking-[0.14em] uppercase outline-none max-[359px]:gap-0.5 max-[359px]:px-1 max-[359px]:tracking-[0.08em] xl:text-[13px]",
            "[&::-webkit-details-marker]:hidden",
            "text-[#e53935] transition-colors hover:text-foreground group-open/nav:text-foreground",
          )}
          aria-label={triggerLabel}
          data-testid="sounds-menu-trigger"
          tabIndex={0}
          aria-controls={popupId}
        >
          {triggerLabel}
          <ChevronDown
            className="h-3.5 w-3.5 opacity-70 transition-transform duration-200 group-open/nav:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div
          id={popupId}
          role="menu"
          className="absolute top-full left-1/2 z-[60] mt-1 flex max-h-[calc(100vh-5rem)] w-[min(calc(100vw-1.5rem),17rem)] -translate-x-1/2 flex-col overflow-hidden border border-border/70 bg-background/95 p-1.5 shadow-lg backdrop-blur-md"
        >
          {profileList}
          {footerLinks}
        </div>
      </details>
      {signUpDialog}
    </>
  );
}
