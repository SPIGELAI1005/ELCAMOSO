"use client";

import { Link, useRouterState } from "@tanstack/react-router";
import { useState } from "react";

import { AccountSignInDialog } from "@/components/AccountSignInDialog";
import { AccountUserIcon } from "@/components/AccountUserIcon";
import { ElcamosoMark } from "@/components/ElcamosoLogo";
import { SmileLevelRing, useSmileStatusState } from "@/components/smiles/SmileRewards";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAccount } from "@/lib/account/AccountProvider";
import { useOptionalFounder } from "@/lib/entitlements/EntitlementsProvider";
import { useReducedMotion } from "@/lib/drive/useReducedMotion";
import { useSettings } from "@/lib/drive/useSettings";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface AccountMenuProps {
  className?: string;
  /** Compact trigger for the mobile sheet list. */
  variant?: "icon" | "row";
  onNavigate?: () => void;
}

export function AccountMenu({ className, variant = "icon", onNavigate }: AccountMenuProps) {
  const { session, isAuthenticated, isLoading, signOut } = useAccount();
  const { settings } = useSettings();
  const reducedMotion = useReducedMotion();
  const location = useRouterState({ select: (s) => s.location });
  const founder = useOptionalFounder();
  const isFounder = isAuthenticated && Boolean(founder);
  const [signInOpen, setSignInOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState(false);

  const returnTo = `${location.pathname}${location.searchStr || ""}` || "/drive";

  async function handleSignOut() {
    setSigningOut(true);
    setSignOutError(false);
    try {
      await signOut();
      setProfileOpen(false);
    } catch {
      setSignOutError(true);
    } finally {
      setSigningOut(false);
    }
  }

  function openAccount() {
    if (isLoading) return;
    if (isAuthenticated) setProfileOpen(true);
    else setSignInOpen(true);
  }

  if (variant === "row") {
    return (
      <>
        <button
          type="button"
          onClick={openAccount}
          className={cn(
            "flex w-full items-center gap-3 px-4 py-4 text-left text-sm tracking-[0.2em] uppercase transition-colors",
            "text-muted-foreground hover:text-foreground",
            className,
          )}
        >
          <AccountUserIcon className="h-4 w-auto shrink-0" />
          <span className="min-w-0 truncate">
            {isLoading
              ? t(settings.language, "nav.account")
              : isAuthenticated
                ? t(settings.language, "nav.profile")
                : t(settings.language, "nav.signIn")}
          </span>
        </button>
        <AccountSignInDialog
          open={signInOpen}
          onOpenChange={setSignInOpen}
          returnTo={returnTo}
          title={t(settings.language, "account.signInTitle")}
          description={t(settings.language, "account.signInBody")}
        />
        <AccountProfileDialog
          open={profileOpen}
          onOpenChange={setProfileOpen}
          email={session?.email ?? ""}
          founderSeat={isFounder ? (founder?.seat ?? null) : undefined}
          signingOut={signingOut}
          signOutError={signOutError}
          onSignOut={() => void handleSignOut()}
          onNavigate={() => {
            setProfileOpen(false);
            onNavigate?.();
          }}
          reducedMotion={reducedMotion}
          language={settings.language}
        />
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={openAccount}
        data-testid="nav-account"
        className={cn(
          "relative inline-flex h-12 w-12 items-center justify-center rounded-full text-foreground transition-colors hover:bg-secondary",
          isAuthenticated && "ring-1 ring-border",
          className,
        )}
        aria-label={
          isAuthenticated ? t(settings.language, "nav.profile") : t(settings.language, "nav.signIn")
        }
      >
        <AccountUserIcon className="h-[1.375rem] w-auto" />
        {isFounder ? (
          <span
            data-testid="nav-founder-dot"
            aria-hidden
            className="absolute top-2.5 right-2.5 h-2 w-2 rounded-full bg-[#e53935] ring-2 ring-background"
          />
        ) : null}
      </button>

      <AccountSignInDialog
        open={signInOpen}
        onOpenChange={setSignInOpen}
        returnTo={returnTo}
        title={t(settings.language, "account.signInTitle")}
        description={t(settings.language, "account.signInBody")}
      />
      <AccountProfileDialog
        open={profileOpen}
        onOpenChange={setProfileOpen}
        email={session?.email ?? ""}
        founderSeat={isFounder ? (founder?.seat ?? null) : undefined}
        signingOut={signingOut}
        signOutError={signOutError}
        onSignOut={() => void handleSignOut()}
        onNavigate={() => {
          setProfileOpen(false);
          onNavigate?.();
        }}
        reducedMotion={reducedMotion}
        language={settings.language}
      />
    </>
  );
}

function AccountProfileDialog({
  open,
  onOpenChange,
  email,
  founderSeat,
  signingOut,
  signOutError,
  onSignOut,
  onNavigate,
  reducedMotion,
  language,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  email: string;
  /** undefined = not a Founder; null = Founder without a seat number. */
  founderSeat?: number | null | undefined;
  signingOut: boolean;
  signOutError: boolean;
  onSignOut: () => void;
  onNavigate: () => void;
  reducedMotion: boolean;
  language: "en" | "de" | "ro";
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md overflow-hidden border-border/60 bg-background p-0 sm:rounded-2xl">
        <div className="relative border-b border-border/60 px-6 pt-10 pb-8">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(245,245,247,0.06),transparent_55%)]" />
          <div className="relative flex flex-col items-center text-center">
            <ElcamosoMark
              intensity={1}
              animate={!reducedMotion}
              reducedMotion={reducedMotion}
              className="h-12 w-auto text-foreground"
            />
            {founderSeat !== undefined ? (
              <span
                data-testid="profile-founder-ribbon"
                className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#e53935]/70 bg-background px-3 py-0.5 text-[10px] font-medium tracking-[0.28em] text-[#e53935] uppercase shadow-[0_0_12px_rgba(229,57,53,0.25)]"
              >
                <span className="h-1 w-1 rounded-full bg-[#e53935]" aria-hidden />
                Founder{founderSeat != null ? ` · #${founderSeat}` : ""}
              </span>
            ) : null}
            <DialogHeader className="mt-6 space-y-2">
              <DialogTitle className="text-center text-xl font-light tracking-tight">
                {t(language, "account.profileTitle")}
              </DialogTitle>
              <DialogDescription className="text-center text-sm text-muted-foreground">
                {email}
              </DialogDescription>
              {founderSeat !== undefined ? (
                <p className="text-center text-[11px] tracking-[0.18em] text-[#e53935]/80 uppercase">
                  Founders Test Crew member
                </p>
              ) : null}
            </DialogHeader>
          </div>
        </div>

        <ProfileSmiles open={open} onNavigate={onNavigate} />
        <div className="space-y-2 px-6 py-6">
          <Link
            to="/settings"
            onClick={onNavigate}
            className="flex h-11 items-center justify-center rounded-full border border-border px-5 text-[11px] tracking-[0.2em] text-muted-foreground uppercase transition-colors hover:border-foreground/30 hover:text-foreground"
          >
            {t(language, "nav.settings")}
          </Link>
          <Link
            to="/pricing"
            onClick={onNavigate}
            className="flex h-11 items-center justify-center rounded-full border border-border px-5 text-[11px] tracking-[0.2em] text-muted-foreground uppercase transition-colors hover:border-foreground/30 hover:text-foreground"
          >
            {t(language, "nav.pricing")}
          </Link>
          <Link
            to="/drive"
            onClick={onNavigate}
            className="flex h-11 items-center justify-center rounded-full border border-border px-5 text-[11px] tracking-[0.2em] text-muted-foreground uppercase transition-colors hover:border-foreground/30 hover:text-foreground"
          >
            {t(language, "nav.drive")}
          </Link>
          <button
            type="button"
            disabled={signingOut}
            onClick={onSignOut}
            className="inline-flex h-11 w-full items-center justify-center rounded-full border border-border text-[11px] tracking-[0.2em] uppercase transition-colors hover:border-foreground/30 disabled:opacity-50"
          >
            {signingOut ? t(language, "account.signingOut") : t(language, "account.signOut")}
          </button>
          {signOutError ? (
            <p role="alert" className="text-sm text-destructive">
              {t(language, "account.signOutFailed")}
            </p>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ProfileSmiles({ open, onNavigate }: { open: boolean; onNavigate: () => void }) {
  const { status, loading } = useSmileStatusState(open);
  return (
    <div className="border-b border-border/60 px-6 py-5">
      <SmileLevelRing status={status} loading={loading} />
      <Link
        to="/smile-shop"
        onClick={onNavigate}
        className="mt-4 flex h-10 items-center justify-center rounded-full border border-[#e53935]/50 text-[11px] tracking-[0.2em] text-foreground uppercase transition-colors hover:border-[#e53935]"
      >
        Smile Shop
      </Link>
    </div>
  );
}
