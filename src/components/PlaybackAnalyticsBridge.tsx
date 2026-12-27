import { useEffect } from "react";
import { useAccount } from "@/lib/account/AccountProvider";
import { getSession } from "@/lib/drive/session";
import { readSettings } from "@/lib/drive/settings";
import { PlaybackObserver } from "@/lib/analytics/playback";
import { track } from "@/lib/analytics/track";

/** No location, speed, waveform, user identifier or hardware-output claim. */
export function PlaybackAnalyticsBridge() {
  const { isAdmin, isLoading } = useAccount();
  useEffect(() => {
    if (isLoading || isAdmin) return;
    const session = getSession();
    const observer = new PlaybackObserver(track);
    let enabled = readSettings().analyticsEnabled;
    let visible = !document.hidden;
    let lastKey: string | null = null;
    const observe = (force = false) => {
      if (!enabled) return;
      const sample = visible ? session.getPlaybackAnalyticsSample() : null;
      const key = sample ? sample.kind + ":" + sample.profileId : null;
      if (force || key !== lastKey) observer.observe(sample, performance.now());
      lastKey = key;
    };
    const syncConsent = () => {
      const next = readSettings().analyticsEnabled;
      if (!next) {
        observer.discard();
        lastKey = null;
      }
      enabled = next;
      if (enabled) observe(true);
    };
    const syncVisibility = () => {
      visible = !document.hidden;
      observe(true);
    };
    const hide = () => {
      visible = false;
      observe(true);
    };
    const show = () => {
      visible = !document.hidden;
      observe(true);
    };
    const unsub = session.subscribe(() => observe());
    const timer = window.setInterval(() => observe(true), 1_000);
    window.addEventListener("elcamoso:settings", syncConsent);
    window.addEventListener("storage", syncConsent);
    document.addEventListener("visibilitychange", syncVisibility);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", show);
    observe(true);
    return () => {
      unsub();
      observer.discard();
      clearInterval(timer);
      window.removeEventListener("elcamoso:settings", syncConsent);
      window.removeEventListener("storage", syncConsent);
      document.removeEventListener("visibilitychange", syncVisibility);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", show);
    };
  }, [isAdmin, isLoading]);
  return null;
}
