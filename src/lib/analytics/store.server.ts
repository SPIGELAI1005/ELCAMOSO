/**
 * Analytics storage on Vercel Blob (private store via blob-env helper).
 * Raw: analytics/raw/<day>/<rand>.json (one put per client batch).
 * Daily: analytics/daily/<day>.json (legacy, read-only; no dashboard compaction).
 * Broadcast: broadcast/messages.json (overwritten by admin).
 */
import { blobAccess, blobConfigured, resolveBlobAuth } from "@/lib/blob/blob-env.server";

import { dayOf, sanitizeBatch } from "./events";

import { readUsageReport, unavailableUsage, type UsageReport } from "./usage-report";

const auth = () => resolveBlobAuth().opts;
export const analyticsConfigured = () => blobConfigured();

const hits = new Map<string, number[]>();
function limited(key: string, max = 30, windowMs = 3600_000) {
  const now = Date.now();
  const l = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  l.push(now);
  hits.set(key, l);
  if (hits.size > 5000) hits.clear();
  return l.length > max;
}

export async function ingestBatch(request: Request) {
  if (!analyticsConfigured()) return { status: 503, body: { error: "Analytics not configured" } };
  const text = (await request.text()).slice(0, 49_000);
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { status: 400, body: { error: "Invalid JSON" } };
  }
  const b = sanitizeBatch(raw);
  if (!b) return { status: 400, body: { error: "Invalid batch" } };
  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || "?";
  if (limited(`ip:${ip}`) || limited(`d:${b.deviceId}`, 12))
    return { status: 429, body: { error: "Too many batches" } };
  const { put } = await import("@vercel/blob");
  const day = dayOf(Date.now());
  const res = await put(`analytics/raw/${day}/${b.device}.json`, JSON.stringify(b), {
    access: blobAccess(),
    addRandomSuffix: true,
    contentType: "application/json",
    ...auth(),
  });
  return {
    status: 200,
    body: { ok: true, events: b.events.length, ref: res.pathname.split("/").pop() },
  };
}

async function readJson<T>(url: string): Promise<T | null> {
  const { get } = await import("@vercel/blob");
  const g = await get(url, { access: blobAccess(), useCache: false, ...auth() });
  if (!g || !g.stream) return null;
  return (await new Response(g.stream).json()) as T;
}

async function listAll(prefix: string) {
  const { list } = await import("@vercel/blob");
  const out: { url: string; pathname: string }[] = [];
  let cursor: string | undefined;
  do {
    const r = await list({ prefix, limit: 1000, ...(cursor ? { cursor } : {}), ...auth() });
    out.push(...r.blobs);
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor && out.length < 10_000);
  return out;
}

/** No analytics GET writes or deletes raw or legacy daily telemetry. */
export async function loadUsageReport(days = 30): Promise<UsageReport> {
  if (!analyticsConfigured()) return unavailableUsage(days);
  const { list } = await import("@vercel/blob");
  return readUsageReport(
    {
      list: async (prefix, limit, cursor) => {
        const page = await list({ prefix, limit, ...(cursor ? { cursor } : {}), ...auth() });
        return {
          blobs: page.blobs,
          hasMore: page.hasMore,
          ...(page.cursor ? { cursor: page.cursor } : {}),
        };
      },
      read: (url) => readJson<unknown>(url),
    },
    days,
  );
}

/* ---------------- broadcast ---------------- */
export interface BroadcastMessage {
  id: string;
  at: string;
  title: string;
  body: string;
}
const BROADCAST = "broadcast/messages.json";

export async function readBroadcast(): Promise<BroadcastMessage[]> {
  if (!analyticsConfigured()) return [];
  const files = await listAll("broadcast/");
  const f = files.find((x) => x.pathname === BROADCAST);
  if (!f) return [];
  return (await readJson<BroadcastMessage[]>(f.url).catch(() => null)) ?? [];
}

export async function writeBroadcast(list: BroadcastMessage[]) {
  const { put } = await import("@vercel/blob");
  await put(BROADCAST, JSON.stringify(list.slice(-20)), {
    access: blobAccess(),
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json",
    ...auth(),
  });
}
