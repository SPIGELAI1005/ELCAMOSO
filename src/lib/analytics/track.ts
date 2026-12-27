/** Consent-only, transactional outbox. Acknowledgment (not beacon acceptance)
 * is the sole successful-delivery signal. No GPS, private paths or error text. */
import { readSettings } from "@/lib/drive/settings";
import { installId } from "@/lib/telemetry/analytics";
import { detectDevice } from "@/lib/feedback/feedback-core";
import { cleanEvent, type AnalyticsEvent, type AnalyticsEventType } from "./events";
import { acknowledge, changeOutbox, emptyOutbox, enqueue, failed, lease } from "./outbox";

function enabled() {
  try {
    return readSettings().analyticsEnabled === true;
  } catch {
    return false;
  }
}
let controller: AbortController | undefined;
function clearIfDisabled() {
  // Retire the old queue instead of transmitting possibly sensitive legacy error text.
  try {
    localStorage.removeItem("elcamoso.analytics.queue.v1");
    localStorage.removeItem("elcamoso.analytics.lastFlush.v1");
  } catch {
    /* blocked storage */
  }
  if (enabled()) return;
  controller?.abort();
  void changeOutbox((s) => {
    delete s.pending;
    Object.assign(s, emptyOutbox());
  }).catch(() => undefined);
}
export function track(t: AnalyticsEventType, p?: AnalyticsEvent["p"]) {
  if (typeof window === "undefined") return;
  if (!enabled()) {
    clearIfDisabled();
    return;
  }
  const event = cleanEvent({ t, at: Date.now(), p });
  if (!event) return;
  void changeOutbox((state) => {
    if (enabled()) enqueue(state, event);
  })
    .then(() => maybeFlush(false))
    .catch(() => undefined);
}
function device() {
  return detectDevice(navigator.userAgent, window.innerWidth) as
    "tesla" | "phone" | "tablet" | "desktop";
}
export function maybeFlush(force: boolean) {
  if (typeof window === "undefined") return;
  if (!enabled()) {
    clearIfDisabled();
    return;
  }
  if (controller) return;
  void changeOutbox((state) =>
    enabled()
      ? lease(
          state,
          Date.now(),
          force,
          { deviceId: installId(), device: device() },
          crypto.randomUUID(),
        )
      : undefined,
  )
    .then(async (batch) => {
      if (!batch || !enabled()) return;
      const abort = new AbortController();
      controller = abort;
      const timer = window.setTimeout(() => abort.abort(), 20_000);
      try {
        const response = await fetch("/api/analytics", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(batch),
          keepalive: true,
          signal: abort.signal,
        });
        if (!response.ok) throw new Error("Not acknowledged");
        const ack = await response.json();
        if (ack?.ok !== true || ack.batchId !== batch.batchId || ack.events !== batch.events.length)
          throw new Error("Mismatched acknowledgment");
        await changeOutbox((state) => acknowledge(state, batch.batchId, Date.now()));
      } catch {
        if (enabled())
          await changeOutbox((state) => failed(state, batch.batchId, Date.now())).catch(
            () => undefined,
          );
      } finally {
        clearTimeout(timer);
        if (controller === abort) controller = undefined;
      }
    })
    .catch(() => undefined);
}

let installed = false;
export function installAnalytics() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  clearIfDisabled();
  track("session_start", { path: location.pathname });
  window.addEventListener(
    "error",
    (e) => {
      const target = e.target as HTMLElement | null;
      if (target && target !== (window as unknown as HTMLElement) && "src" in target) {
        const src = String((target as HTMLAudioElement).src ?? "");
        if (/\.(mp3|wav|ogg|m4a|flac|opus)(\?|$)|sound-assets/i.test(src)) {
          track("sound_load_fail", { kind: "asset" });
          return;
        }
      }
      track("client_error", { kind: "javascript" });
    },
    true,
  );
  window.addEventListener("unhandledrejection", () => track("client_error", { kind: "rejection" }));
  window.addEventListener("elcamoso:analytics", (e) => {
    if ((e as CustomEvent<{ name: string }>).detail?.name === "audio_error")
      track("sound_load_fail", { kind: "audio_error" });
  });
  document.addEventListener("visibilitychange", () => maybeFlush(document.hidden));
  window.addEventListener("pagehide", () => maybeFlush(true));
  window.addEventListener("online", () => maybeFlush(true));
  window.addEventListener("elcamoso:settings", clearIfDisabled);
  window.addEventListener("storage", (e) => {
    if (!e.key || e.key === "elcamoso.settings") clearIfDisabled();
  });
  window.setInterval(() => maybeFlush(false), 120_000);
}
