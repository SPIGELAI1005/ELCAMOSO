import { SOUND_PROFILES } from "@/lib/sound/profiles";
import { resolveDriveShiftPersona } from "@/lib/drive/drive-shift-persona";

/** Anonymous analytics events (shared). No personal data, no locations. */
export const ANALYTICS_EVENT_TYPES = [
  "session_start",
  "drive_end",
  "sound_listen",
  "playback_start",
  "playback_time",
  "playback_end",
  "shift_mode",
  "smiles_shown",
  "smiles_shared",
  "share_visit",
  "client_error",
  "sound_load_fail",
] as const;
export type AnalyticsEventType = (typeof ANALYTICS_EVENT_TYPES)[number];

export interface AnalyticsEvent {
  t: AnalyticsEventType;
  /** epoch ms */
  at: number;
  /** small flat props: strings ≤ 80 chars, finite numbers */
  p?: Record<string, string | number | boolean>;
}

export interface AnalyticsBatch {
  deviceId: string;
  device: "tesla" | "phone" | "tablet" | "desktop" | "unknown";
  events: AnalyticsEvent[];
}

export const MAX_EVENTS_PER_BATCH = 300;
export const MAX_BATCH_BYTES = 48_000;

const PROP_KEYS = new Set([
  "profileId",
  "ms",
  "km",
  "durationMs",
  "mode",
  "path",
  "msg",
  "kind",
  "score",
  "test",
  "complete",
]);

const profileMap = new Map(SOUND_PROFILES.map((p) => [p.id, p]));
const publicPaths = new Set([
  "/",
  "/drive",
  "/sounds",
  "/garage",
  "/settings",
  "/explore",
  "/studio",
  "/pricing",
]);
const shareKinds = new Set([
  "sound",
  "drive-song",
  "drive-sound",
  "web-share",
  "copy",
  "download",
  "whatsapp",
  "facebook",
  "telegram",
  "email",
]);
/** The current ingestion protocol accepts only event-specific known labels and
 * bounded aggregate numbers. Historical readers retain their original format. */
export function cleanEvent(raw: unknown, now = Date.now()): AnalyticsEvent | null {
  if (!raw || typeof raw !== "object") return null;
  const e = raw as AnalyticsEvent;
  if (
    !ANALYTICS_EVENT_TYPES.includes(e.t) ||
    !Number.isFinite(e.at) ||
    e.at < now - 7 * 86400_000 ||
    e.at > now + 60_000
  )
    return null;
  const source = e.p ?? {};
  const p: NonNullable<AnalyticsEvent["p"]> = {};
  const profile =
    typeof source["profileId"] === "string" ? profileMap.get(source["profileId"]) : undefined;
  if (
    profile &&
    ["drive_end", "sound_listen", "shift_mode", "smiles_shown", "share_visit"].includes(e.t)
  )
    p["profileId"] = profile.id;
  if (source["test"] === true || profile?.id === "caravan-carriage") p["test"] = true;
  const bounded = (key: string, maximum: number) => {
    const v = source[key];
    if (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= maximum)
      p[key] = Math.round(v * 10) / 10;
  };
  if (e.t === "drive_end") {
    bounded("km", 2500);
    bounded("durationMs", 86400_000);
  }
  if (e.t === "sound_listen") bounded("ms", 86400_000);
  if (e.t === "playback_start" || e.t === "playback_time" || e.t === "playback_end") {
    if (!profile || (source["kind"] !== "drive" && source["kind"] !== "audition")) return null;
    p["profileId"] = profile.id;
    p["kind"] = source["kind"];
    if (e.t !== "playback_start") {
      bounded("ms", 86400_000);
      if (typeof p["ms"] !== "number" || p["ms"] <= 0) return null;
    }
    if (e.t === "playback_end") p["complete"] = source["complete"] === true;
  }

  if (
    e.t === "shift_mode" &&
    profile &&
    resolveDriveShiftPersona(profile).modes.some((mode) => mode.id === source["mode"])
  )
    p["mode"] = source["mode"]!;
  if (e.t === "session_start" && typeof source["path"] === "string")
    p["path"] = publicPaths.has(source["path"]) ? source["path"] : "other";
  if (
    (e.t === "share_visit" || e.t === "smiles_shared") &&
    typeof source["kind"] === "string" &&
    shareKinds.has(source["kind"])
  )
    p["kind"] = source["kind"];
  if (e.t === "client_error") p["msg"] = "JavaScript";
  if (e.t === "sound_load_fail") p["kind"] = source["kind"] === "asset" ? "asset" : "audio_error";
  return { t: e.t, at: e.at, p };
}

export function sanitizeBatch(
  raw: unknown,
  options?: { historical?: boolean },
): AnalyticsBatch | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const deviceId = typeof r["deviceId"] === "string" ? r["deviceId"] : "";
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(deviceId)) return null;
  const device = ["tesla", "phone", "tablet", "desktop"].includes(r["device"] as string)
    ? (r["device"] as AnalyticsBatch["device"])
    : "unknown";
  const list = Array.isArray(r["events"]) ? r["events"].slice(0, MAX_EVENTS_PER_BATCH) : [];
  const now = Date.now();
  const events: AnalyticsEvent[] = [];
  for (const e of list) {
    if (!e || typeof e !== "object") continue;
    if (!options?.historical) {
      const event = cleanEvent(e, now);
      if (event) events.push(event);
      continue;
    }
    const ev = e as Record<string, unknown>;
    if (!ANALYTICS_EVENT_TYPES.includes(ev["t"] as AnalyticsEventType)) continue;
    if (options?.historical && typeof ev["at"] !== "number") continue;
    const at = typeof ev["at"] === "number" ? ev["at"] : now;
    if (!Number.isFinite(at) || Math.abs(at) > 8.64e15) continue;
    if (!options?.historical && (at > now + 60_000 || at < now - 45 * 86400_000)) continue;
    const p: Record<string, string | number | boolean> = {};
    const rp = ev["p"] && typeof ev["p"] === "object" ? (ev["p"] as Record<string, unknown>) : {};
    for (const [k, v] of Object.entries(rp)) {
      if (!PROP_KEYS.has(k)) continue;
      if (typeof v === "string") p[k] = v.slice(0, 80);
      else if (typeof v === "number" && Number.isFinite(v)) p[k] = Math.round(v * 1000) / 1000;
      else if (typeof v === "boolean") p[k] = v;
    }
    events.push({ t: ev["t"] as AnalyticsEventType, at, p });
  }
  return events.length ? { deviceId, device, events } : null;
}

/* ---------------- aggregation ---------------- */
export interface DayAggregate {
  day: string;
  /** anonymous deviceId → kind */
  devices: Record<string, string>;
  drives: number;
  km: number;
  driveMs: number;
  plays: Record<string, number>;
  listenMs: Record<string, number>;
  quickSkips: Record<string, number>;
  drivePlaybackStarts: Record<string, number>;
  auditionPlaybackStarts: Record<string, number>;
  drivePlaybackMs: Record<string, number>;
  auditionPlaybackMs: Record<string, number>;
  driveShortSegments: Record<string, number>;
  auditionShortSegments: Record<string, number>;
  shiftModes: Record<string, number>;
  smilesShown: number;
  smilesShared: number;
  shareVisits: number;
  errors: number;
  soundLoadFails: number;
  teslaErrors: number;
  topErrors: Record<string, number>;
  test: number;
}

export function emptyDay(day: string): DayAggregate {
  return {
    day,
    devices: {},
    drives: 0,
    km: 0,
    driveMs: 0,
    plays: {},
    listenMs: {},
    quickSkips: {},
    drivePlaybackStarts: {},
    auditionPlaybackStarts: {},
    drivePlaybackMs: {},
    auditionPlaybackMs: {},
    driveShortSegments: {},
    auditionShortSegments: {},
    shiftModes: {},
    smilesShown: 0,
    smilesShared: 0,
    shareVisits: 0,
    errors: 0,
    soundLoadFails: 0,
    teslaErrors: 0,
    topErrors: {},
    test: 0,
  };
}

const inc = (o: Record<string, number>, k: string, by = 1) => {
  if (k === "__proto__" || k === "constructor" || k === "prototype") return;
  const previous = Object.prototype.hasOwnProperty.call(o, k) ? (o[k] ?? 0) : 0;
  o[k] = previous + by;
};
export const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);

export function addBatch(days: Map<string, DayAggregate>, b: AnalyticsBatch) {
  for (const e of b.events) {
    const d = dayOf(e.at);
    let a = days.get(d);
    if (!a) days.set(d, (a = emptyDay(d)));
    if (e.p?.["test"]) {
      a.test++;
      continue;
    }
    a.devices[b.deviceId] = b.device;
    const p = e.p ?? {};
    const prof = String(p["profileId"] ?? "unknown");
    switch (e.t) {
      case "drive_end":
        a.drives++;
        a.km += Number(p["km"] ?? 0);
        a.driveMs += Number(p["durationMs"] ?? 0);
        break;
      case "sound_listen": {
        const ms = Number(p["ms"] ?? 0);
        inc(a.plays, prof);
        inc(a.listenMs, prof, ms);
        if (ms < 10_000) inc(a.quickSkips, prof);
        break;
      }
      case "playback_start":
      case "playback_time":
      case "playback_end": {
        const kind = p["kind"];
        if (kind !== "drive" && kind !== "audition") break;
        if (e.t === "playback_start")
          inc(kind === "drive" ? a.drivePlaybackStarts : a.auditionPlaybackStarts, prof);
        if (e.t === "playback_time")
          inc(
            kind === "drive" ? a.drivePlaybackMs : a.auditionPlaybackMs,
            prof,
            Number(p["ms"] ?? 0),
          );
        if (e.t === "playback_end" && p["complete"] === true && Number(p["ms"]) < 10_000)
          inc(kind === "drive" ? a.driveShortSegments : a.auditionShortSegments, prof);
        break;
      }
      case "shift_mode":
        inc(a.shiftModes, String(p["mode"] ?? "unknown"));
        break;
      case "smiles_shown":
        a.smilesShown++;
        break;
      case "smiles_shared":
        a.smilesShared++;
        break;
      case "share_visit":
        a.shareVisits++;
        break;
      case "client_error":
        a.errors++;
        if (b.device === "tesla") a.teslaErrors++;
        inc(a.topErrors, String(p["msg"] ?? "error").slice(0, 80));
        break;
      case "sound_load_fail":
        a.soundLoadFails++;
        if (b.device === "tesla") a.teslaErrors++;
        break;
      default:
        break;
    }
  }
}

export function mergeDays(list: DayAggregate[]) {
  const t = emptyDay("total");
  for (const a of list) {
    Object.assign(t.devices, a.devices);
    for (const k of [
      "drives",
      "km",
      "driveMs",
      "smilesShown",
      "smilesShared",
      "shareVisits",
      "errors",
      "soundLoadFails",
      "teslaErrors",
      "test",
    ] as const)
      t[k] += a[k];
    for (const k of [
      "plays",
      "listenMs",
      "quickSkips",
      "shiftModes",
      "topErrors",
      "drivePlaybackStarts",
      "auditionPlaybackStarts",
      "drivePlaybackMs",
      "auditionPlaybackMs",
      "driveShortSegments",
      "auditionShortSegments",
    ] as const)
      for (const [x, v] of Object.entries(a[k])) inc(t[k], x, v);
  }
  return t;
}

export function deviceKinds(devices: Record<string, string>) {
  const o: Record<string, number> = {};
  for (const k of Object.values(devices)) inc(o, k);
  return o;
}
