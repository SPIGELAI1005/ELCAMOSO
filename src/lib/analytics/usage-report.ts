import {
  addBatch,
  dayOf,
  deviceKinds,
  emptyDay,
  mergeDays,
  sanitizeBatch,
  type DayAggregate,
} from "./events";

import { isModernPath } from "./ingest";

const DAY = 86400_000;
const LIMIT = 2_000;
const PAGE = 200;
const CONCURRENCY = 8;
const MAX_RAW_LIST_PAGES = 160;
const DEVICE_KINDS = new Set(["tesla", "phone", "tablet", "desktop", "unknown"]);
const NUM_KEYS = [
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
] as const;
const MAP_KEYS = ["plays", "listenMs", "quickSkips", "shiftModes", "topErrors"] as const;
const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const validNumber = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0;
const safeKey = (k: string) => k !== "__proto__" && k !== "constructor" && k !== "prototype";

export type UsageIssue =
  | "scan-limit"
  | "list-failed"
  | "read-failed"
  | "invalid-record"
  | "legacy-daily"
  | "legacy-overlap";
export interface ReceiptCoverage {
  /** These are receipt date listings, not proof of complete event-day metrics. */
  requested: number;
  complete: number;
  partial: number;
  unscanned: number;
}
export type UsageReport =
  | {
      status: "unavailable";
      asOf: string;
      range: number;
      issues: UsageIssue[];
    }
  | {
      status: "complete" | "partial";
      asOf: string;
      range: number;
      issues: UsageIssue[];
      days: { day: string; activeDevices: number }[];
      dau: number;
      wau: number;
      types: Record<string, number>;
      total: Omit<DayAggregate, "devices">;
      receiptCoverage?: ReceiptCoverage;
    };
type Ref = { pathname: string; url: string };
export interface UsageReadStore {
  list(
    prefix: string,
    limit: number,
    cursor?: string,
  ): Promise<{ blobs: Ref[]; hasMore: boolean; cursor?: string }>;
  read(url: string): Promise<unknown>;
}

export function usageRange(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(90, Math.max(7, Math.floor(n))) : 30;
}

function readDaily(raw: unknown, day: string): DayAggregate | null {
  if (!record(raw) || raw["day"] !== day || !record(raw["devices"])) return null;
  const a = emptyDay(day);
  for (const [k, v] of Object.entries(raw["devices"])) {
    if (!/^[a-zA-Z0-9-]{8,64}$/.test(k) || typeof v !== "string" || !DEVICE_KINDS.has(v))
      return null;
    a.devices[k] = v;
  }
  for (const k of NUM_KEYS) {
    if (!validNumber(raw[k])) return null;
    a[k] = raw[k];
  }
  for (const k of MAP_KEYS) {
    const values = raw[k];
    if (!record(values)) return null;
    for (const [name, n] of Object.entries(values)) {
      if (!safeKey(name) || !validNumber(n)) return null;
      a[k][name] = n;
    }
  }
  return a;
}

export function unavailableUsage(
  range: number,
  now = Date.now(),
  issues: UsageIssue[] = [],
): UsageReport {
  return {
    status: "unavailable",
    range: usageRange(range),
    asOf: new Date(now).toISOString(),
    issues,
  };
}

/** A read-only adapter by construction; no put, delete, compaction, or migrations. */
export async function readUsageReport(
  store: UsageReadStore,
  requested = 30,
  now = Date.now(),
): Promise<UsageReport> {
  const range = usageRange(requested);
  const today = dayOf(now);
  const since = dayOf(now - (range - 1) * DAY);
  const receiptSince = dayOf(now - range * DAY);
  const issues = new Set<UsageIssue>();
  let listSuccess = 0;
  let listed = 0;
  let reads = 0;
  let attemptedReads = 0;
  const map = new Map<string, DayAggregate>();
  const legacyDates = new Set<string>();

  // Legacy daily summaries have at most one expected file per date. Their
  // monthly prefixes remain economical; raw records use day partitions below.
  const months = [
    ...new Set(Array.from({ length: range + 1 }, (_, i) => dayOf(now - i * DAY).slice(0, 7))),
  ];
  async function scan(prefix: string): Promise<Ref[]> {
    const found = new Map<string, Ref>();
    let seen = 0;
    let pages = 0;
    for (const month of months) {
      let cursor: string | undefined;
      if (seen >= LIMIT || pages >= MAX_RAW_LIST_PAGES) {
        issues.add("scan-limit");
        break;
      }
      try {
        while (true) {
          const limit = Math.min(PAGE, LIMIT - seen);
          pages++;
          const page = await store.list(prefix + month, limit, cursor);
          listSuccess++;
          const refs = page.blobs.slice(0, limit);
          seen += refs.length;
          listed += refs.length;
          for (const ref of refs) found.set(ref.pathname, ref);
          if (page.blobs.length > limit) {
            issues.add("scan-limit");
            break;
          }
          if (!page.hasMore) break;
          if (
            seen >= LIMIT ||
            pages >= MAX_RAW_LIST_PAGES ||
            !refs.length ||
            !page.cursor ||
            page.cursor === cursor
          ) {
            issues.add("scan-limit");
            break;
          }
          cursor = page.cursor;
        }
      } catch {
        issues.add("list-failed");
      }
    }
    return [...found.values()];
  }

  // Raw files are partitioned by receipt day. Listing a month in lexical
  // order can exhaust the cap on unrelated earlier days within that month.
  // Request exact relevant dates, newest first, in bounded waves. Within a
  // wave each date receives its first page before a busy date gets another.
  async function scanRaw(): Promise<{ refs: Ref[]; coverage: ReceiptCoverage }> {
    const dates = Array.from({ length: range + 1 }, (_, i) => ({
      day: dayOf(now - i * DAY),
      cursor: undefined as string | undefined,
      started: false,
      complete: false,
      stopped: false,
    }));
    const found = new Map<string, Ref>();
    let seen = 0;
    let pages = 0;
    while (seen < LIMIT && pages < MAX_RAW_LIST_PAGES) {
      const group = dates
        .filter((d) => !d.stopped)
        .slice(0, Math.min(CONCURRENCY, LIMIT - seen, MAX_RAW_LIST_PAGES - pages));
      if (!group.length) break;
      const limit = Math.min(PAGE, Math.floor((LIMIT - seen) / group.length));
      pages += group.length;
      const responses = await Promise.all(
        group.map(async (d) => {
          d.started = true;
          const prefix = "analytics/raw/" + d.day + "/";
          try {
            return { ok: true as const, prefix, page: await store.list(prefix, limit, d.cursor) };
          } catch {
            return { ok: false as const };
          }
        }),
      );
      for (let i = 0; i < group.length; i++) {
        const d = group[i]!;
        const r = responses[i]!;
        if (!r.ok) {
          issues.add("list-failed");
          d.stopped = true;
          continue;
        }
        listSuccess++;
        const refs = r.page.blobs.slice(0, limit);
        seen += refs.length;
        listed += refs.length;
        let invalidRef = false;
        for (const ref of refs) {
          if (!ref.pathname.startsWith(r.prefix) || found.has(ref.pathname)) {
            // A shifting/inconsistent listing is not a complete receipt scan.
            issues.add("invalid-record");
            invalidRef = true;
            continue;
          }
          found.set(ref.pathname, ref);
        }
        if (invalidRef) {
          d.stopped = true;
          continue;
        }
        if (r.page.blobs.length > limit) {
          issues.add("scan-limit");
          d.stopped = true;
          continue;
        }
        if (!r.page.hasMore) {
          d.complete = true;
          d.stopped = true;
          continue;
        }
        if (!refs.length || !r.page.cursor || r.page.cursor === d.cursor) {
          issues.add("scan-limit");
          d.stopped = true;
          continue;
        }
        d.cursor = r.page.cursor;
      }
    }
    if (dates.some((d) => !d.stopped)) issues.add("scan-limit");
    const complete = dates.filter((d) => d.complete).length;
    const unscanned = dates.filter((d) => !d.started).length;
    return {
      refs: [...found.values()],
      coverage: {
        requested: dates.length,
        complete,
        unscanned,
        partial: dates.length - complete - unscanned,
      },
    };
  }

  async function readEach(refs: Ref[], consume: (ref: Ref, value: unknown) => void) {
    attemptedReads += refs.length;
    for (let i = 0; i < refs.length; i += CONCURRENCY) {
      // Preserve processing order even if reads resolve at different times.
      const slice = refs.slice(i, i + CONCURRENCY);
      const values = await Promise.all(
        slice.map(async (ref) => {
          try {
            const value = await store.read(ref.url);
            if (value == null) throw new Error("Missing");
            return { ok: true as const, value };
          } catch {
            issues.add("read-failed");
            return { ok: false as const };
          }
        }),
      );
      for (let j = 0; j < slice.length; j++) {
        const result = values[j];
        if (result?.ok) {
          reads++;
          try {
            consume(slice[j]!, result.value);
          } catch {
            issues.add("invalid-record");
          }
        }
      }
    }
  }

  const dailies = await scan("analytics/daily/");
  await readEach(
    dailies.filter((ref) => {
      const day = ref.pathname.match(/^analytics\/daily\/(\d{4}-\d{2}-\d{2})\.json$/)?.[1];
      if (!day) {
        issues.add("invalid-record");
        return false;
      }
      // A prior receipt day may contain an event timestamp just after midnight.
      if (day >= receiptSince && day <= today) legacyDates.add(day);
      return day >= since && day <= today;
    }),
    (ref, value) => {
      const day = ref.pathname.slice("analytics/daily/".length, -5);
      issues.add("legacy-daily");
      const aggregate = readDaily(value, day);
      if (!aggregate) {
        issues.add("invalid-record");
        return;
      }
      map.set(day, aggregate);
    },
  );

  const { refs: raws, coverage: receiptCoverage } = await scanRaw();
  await readEach(
    raws.filter((ref) => {
      const day = ref.pathname.match(/^analytics\/raw\/(\d{4}-\d{2}-\d{2})\//)?.[1];
      if (!day) {
        issues.add("invalid-record");
        return false;
      }
      if (day < receiptSince || day > today) return false;
      if (legacyDates.has(day) && !isModernPath(ref.pathname)) {
        // Old daily files had no processed-batch ledger. Never add ambiguous same-receipt
        // raw data to them; preserve it on disk for an explicitly authorized reconciliation.
        issues.add("legacy-overlap");
        return false;
      }
      return true;
    }),
    (_ref, value) => {
      const batch = sanitizeBatch(value, { historical: true });
      if (!batch || !record(value) || !Array.isArray(value["events"])) {
        issues.add("invalid-record");
        return;
      }
      if (batch.events.length !== value["events"].length) issues.add("invalid-record");
      const events = batch.events.filter((e) => {
        const props = e.p ?? {};
        const numeric =
          e.t === "drive_end"
            ? ["km", "durationMs"]
            : ["sound_listen", "playback_time", "playback_end"].includes(e.t)
              ? ["ms"]
              : [];
        if (numeric.some((k) => !validNumber(props[k] ?? 0))) {
          issues.add("invalid-record");
          return false;
        }
        const d = dayOf(e.at);
        return d >= since && d <= today;
      });
      addBatch(map, { ...batch, events });
    },
  );

  if (
    !listSuccess ||
    (attemptedReads > 0 && reads === 0) ||
    (issues.has("list-failed") && !reads && listed === 0)
  ) {
    return unavailableUsage(range, now, [...issues]);
  }
  const days = Array.from({ length: range }, (_, i) => {
    const day = dayOf(now - (range - 1 - i) * DAY);
    return map.get(day) ?? emptyDay(day);
  });
  const merged = mergeDays(days);
  const { devices, ...total } = merged;
  const errorCategories: Record<string, number> = {};
  for (const [message, count] of Object.entries(total.topErrors)) {
    const category = /audio|decode|worklet|sound/i.test(message)
      ? "Audio"
      : /permission|denied|geolocation|location/i.test(message)
        ? "Permission / location"
        : /network|timeout|fetch|offline/i.test(message)
          ? "Network"
          : /typeerror|referenceerror|syntaxerror/i.test(message)
            ? "JavaScript"
            : "Other client error";
    errorCategories[category] = (errorCategories[category] ?? 0) + count;
  }
  total.topErrors = errorCategories;

  return {
    status: issues.size ? "partial" : "complete",
    asOf: new Date(now).toISOString(),
    range,
    issues: [...issues],
    days: days.map((d) => ({ day: d.day, activeDevices: Object.keys(d.devices).length })),
    dau: Object.keys(days[days.length - 1]!.devices).length,
    wau: Object.keys(mergeDays(days.slice(-7)).devices).length,
    types: deviceKinds(devices),
    total,
    receiptCoverage,
  };
}
