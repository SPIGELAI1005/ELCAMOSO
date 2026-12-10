"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { AccountSignInDialog } from "@/components/AccountSignInDialog";
import { getSession } from "@/lib/drive/session";
import { useSettings } from "@/lib/drive/useSettings";
import { useFeatureAccess } from "@/lib/entitlements/selectors";
import {
  CHRISTMAS_GUEST_TICK_SECONDS,
  christmasGuestGoverns,
  christmasGuestPromptCopy,
  christmasGuestRemainingSeconds,
  getChristmasGuestState,
  subscribeChristmasGuest,
  tickChristmasGuest,
} from "@/lib/drive-special-cap/christmas-guest";

type Prompt = "stopped" | "timeup" | null;

/**
 * Christmas Special, signed-out visitors: counts 30 free minutes/day in localStorage (one coarse
 * tick every 5 s, credited by wall-clock time, so no per-frame work), shows the remaining time,
 * and offers the Sign up prompt (a) when the guest stops one of the three sounds and (b) when the
 * 30 minutes run out (playback is stopped first). Signed-in accounts are handled by
 * DriveSpecialCapBridge.
 */
export function ChristmasGuestBridge() {
  const { settings } = useSettings();
  const access = useFeatureAccess();
  useSyncExternalStore(
    subscribeChristmasGuest,
    () => getChristmasGuestState().version,
    () => 0,
  );
  const [prompt, setPrompt] = useState<Prompt>(null);
  const [authOpen, setAuthOpen] = useState<"sign_up" | "sign_in" | null>(null);
  // True while a guest is playing a Christmas sound; cleared when the session ends.
  const wasPlaying = useRef(false);
  // Set by the time-up path so the end of that same session does not also count as a user stop.
  const endedByTimeUp = useRef(false);
  // Wall clock of the last counted moment.
  const lastTick = useRef(0);

  const now = Date.now();
  const playing =
    access.isLiveDrive && christmasGuestGoverns(settings.profileId, access.isSignedIn, now);
  const remaining = christmasGuestRemainingSeconds(now);

  // (b) 30 minutes used up while playing: stop playback first, then show the prompt.
  useEffect(() => {
    if (!playing || remaining > 0) return;
    wasPlaying.current = true;
    endedByTimeUp.current = true;
    void getSession().stop();
    setPrompt("timeup");
  }, [playing, remaining]);

  // (a) The guest stopped a Christmas sound (session left the live state).
  useEffect(() => {
    if (playing) {
      wasPlaying.current = true;
      return;
    }
    if (!wasPlaying.current) return;
    // Still live but no longer governed (e.g. switched to another sound) or not live any more.
    if (access.isLiveDrive) return;
    wasPlaying.current = false;
    if (endedByTimeUp.current) {
      endedByTimeUp.current = false;
      return;
    }
    if (access.isSignedIn) return;
    setPrompt((p) => p ?? "stopped");
  }, [playing, access.isLiveDrive, access.isSignedIn]);

  // Counting: one timer every 5 s while playing; credits elapsed wall-clock seconds.
  useEffect(() => {
    if (!playing) return;
    lastTick.current = Date.now();
    const flush = () => {
      const t = Date.now();
      const elapsed = (t - lastTick.current) / 1000;
      lastTick.current = t;
      if (elapsed > 0) tickChristmasGuest(elapsed, t);
    };
    const id = window.setInterval(flush, CHRISTMAS_GUEST_TICK_SECONDS * 1000);
    return () => {
      window.clearInterval(id);
      flush();
    };
  }, [playing, settings.profileId]);

  useEffect(() => {
    if (access.isSignedIn) setPrompt(null);
  }, [access.isSignedIn]);

  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (import.meta.env.PROD) return;
    setPreview(new URLSearchParams(window.location.search).get("christmasGuestPreview"));
  }, []);

  const copy = christmasGuestPromptCopy(settings.language);
  const showPill = (playing && remaining > 0) || preview === "countdown";
  const shownPrompt: Prompt =
    prompt ?? (preview === "stopped" ? "stopped" : preview === "timeup" ? "timeup" : null);
  const shown = preview === "countdown" && !playing ? 12 * 60 + 34 : remaining;

  return (
    <>
      {showPill ? (
        <div
          data-testid="christmas-guest-countdown"
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 top-16 z-40 flex justify-center px-4"
        >
          <span className="rounded-full border border-white/15 bg-black/80 px-4 py-1.5 text-xs font-medium tabular-nums text-white shadow-lg backdrop-blur">
            {copy.remaining(Math.floor(shown / 60), shown % 60)}
          </span>
        </div>
      ) : null}
      {shownPrompt && !authOpen ? (
        <div
          data-testid="christmas-guest-prompt"
          data-reason={shownPrompt}
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-5"
        >
          <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-neutral-950 p-6 text-center text-white shadow-2xl">
            <h2 className="text-lg font-semibold">
              {shownPrompt === "timeup" ? copy.timeUpTitle : copy.stoppedTitle}
            </h2>
            <p className="mt-2 text-sm text-white/70">{copy.body}</p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                data-testid="christmas-guest-signup"
                className="rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-black"
                onClick={() => setAuthOpen("sign_up")}
              >
                {copy.signUp}
              </button>
              <button
                type="button"
                data-testid="christmas-guest-signin"
                className="rounded-full border border-white/30 px-4 py-2.5 text-sm font-semibold text-white"
                onClick={() => setAuthOpen("sign_in")}
              >
                {copy.signIn}
              </button>
              <button
                type="button"
                data-testid="christmas-guest-close"
                className="rounded-full px-4 py-2 text-sm text-white/70"
                onClick={() => {
                  setPrompt(null);
                  setPreview(null);
                }}
              >
                {copy.close}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      <AccountSignInDialog
        open={authOpen != null}
        onOpenChange={(open) => {
          if (!open) {
            setAuthOpen(null);
            setPrompt(null);
            setPreview(null);
          }
        }}
        returnTo="/drive"
        title={authOpen === "sign_in" ? copy.signInTitle : copy.signUpTitle}
        description={authOpen === "sign_in" ? copy.signInDescription : copy.signUpDescription}
      />
    </>
  );
}
