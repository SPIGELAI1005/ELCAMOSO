/**
 * Analytics storage on Vercel Blob (private store via blob-env helper).
 * Raw: analytics/raw/<day>/<rand>.json (one put per client batch).
 * Daily: analytics/daily/<day>.json (legacy, read-only; no dashboard compaction).
 * Broadcast: broadcast/messages.json (overwritten by admin).
 */
import { blobAccess, blobConfigured, resolveBlobAuth } from "@/lib/blob/blob-env.server";

import { dayOf, sanitizeBatch } from "./events";
import { boundedJson, modernBatch, persistBatch } from "./ingest";
import { configuredAnalyticsQuota } from "./quota.server";

import { readUsageReport, unavailableUsage, type UsageReport } from "./usage-report";

const auth = () => resolveBlobAuth().opts;
export const analyticsConfigured = () => blobConfigured() && blobAccess() === "private";

export async function ingestBatch(request: Request) {
  if (!analyticsConfigured())
    return { status: 503, body: { error: "Private analytics storage unavailable" } };
  let raw: unknown;
  try {
    raw = await boundedJson(request);
  } catch (error) {
    return {
      status: error instanceof RangeError ? 413 : 400,
      body: { error: "Invalid or oversized batch" },
    };
  }
  const v2 = raw && typeof raw === "object" && "version" in raw;
  const modern = v2 ? modernBatch(raw) : null;
  const batch = v2 ? modern : sanitizeBatch(raw);
  if (!batch) return { status: 400, body: { error: "Invalid batch" } };
  const quota = await configuredAnalyticsQuota(request, batch.deviceId);
  if (quota !== "allowed")
    return {
      status: quota === "limited" ? 429 : 503,
      body: { error: "Analytics temporarily unavailable" },
    };
  const { put } = await import("@vercel/blob");
  if (modern) {
    const body = await persistBatch(
      {
        create: async (pathname, data) => {
          await put(pathname, data, {
            access: "private",
            addRandomSuffix: false,
            allowOverwrite: false,
            contentType: "application/json",
            ...auth(),
          });
        },
        read: (pathname) => readJson<unknown>(pathname),
      },
      modern,
    );
    return { status: 200, body };
  }
  // Old cached clients can still submit sanitized events; only v2 has stable
  // retry identities. No new public/private storage configuration is changed.
  const day = dayOf(Date.now());
  const res = await put(`analytics/raw/${day}/${batch.device}.json`, JSON.stringify(batch), {
    access: "private",
    addRandomSuffix: true,
    contentType: "application/json",
    ...auth(),
  });
  return {
    status: 200,
    body: { ok: true, events: batch.events.length, ref: res.pathname.split("/").pop() },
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
  if (!blobConfigured()) return [];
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
