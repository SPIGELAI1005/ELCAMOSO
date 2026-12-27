import { dayOf, MAX_BATCH_BYTES, MAX_EVENTS_PER_BATCH, sanitizeBatch } from "./events";
import type { PendingBatch } from "./outbox";
import { OUTBOX_TTL } from "./outbox";

export async function boundedJson(request: Request): Promise<unknown> {
  const size = Number(request.headers.get("content-length") ?? 0);
  if (size > MAX_BATCH_BYTES) throw new RangeError("Batch too large");
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Missing body");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BATCH_BYTES) throw new RangeError("Batch too large");
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return JSON.parse(text);
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

export function modernBatch(raw: unknown, now = Date.now()): PendingBatch | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as PendingBatch;
  if (
    r.version !== 2 ||
    !Number.isSafeInteger(r.createdAt) ||
    r.createdAt < now - OUTBOX_TTL ||
    r.createdAt > now + 60_000 ||
    typeof r.batchId !== "string" ||
    !/^\d{13}-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
      r.batchId,
    ) ||
    !r.batchId.startsWith(String(r.createdAt) + "-") ||
    !Array.isArray(r.events) ||
    r.events.length > MAX_EVENTS_PER_BATCH
  )
    return null;
  const clean = sanitizeBatch(raw);
  if (!clean || clean.events.length !== r.events.length) return null;
  return { version: 2, batchId: r.batchId, createdAt: r.createdAt, ...clean };
}

export function batchPath(batch: Pick<PendingBatch, "createdAt" | "batchId">) {
  return `analytics/raw/${dayOf(batch.createdAt)}/v2-${batch.batchId}.json`;
}
export function isModernPath(pathname: string) {
  return /^analytics\/raw\/\d{4}-\d{2}-\d{2}\/v2-\d{13}-[0-9a-f-]{36}\.json$/.test(pathname);
}
export interface ImmutableBatchStore {
  create(path: string, body: string): Promise<void>;
  read(path: string): Promise<unknown>;
}
/** A retry after successful storage but lost HTTP response gets the same ack.
 * Any conflicting payload fails; a transient read/write failure never acks. */
export async function persistBatch(store: ImmutableBatchStore, batch: PendingBatch) {
  const path = batchPath(batch);
  const body = JSON.stringify(batch);
  try {
    await store.create(path, body);
  } catch {
    const existing = await store.read(path);
    if (JSON.stringify(existing) !== body) throw new Error("Unconfirmed analytics batch");
  }
  return { ok: true, batchId: batch.batchId, events: batch.events.length };
}
