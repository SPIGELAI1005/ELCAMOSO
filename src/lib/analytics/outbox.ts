import type { AnalyticsBatch, AnalyticsEvent } from "./events";
export const OUTBOX_TTL = 7 * 86400_000;
export const MAX_QUEUED = 200;
export interface PendingBatch extends AnalyticsBatch {
  version: 2;
  batchId: string;
  createdAt: number;
}
export interface Outbox {
  events: AnalyticsEvent[];
  pending?: PendingBatch;
  nextAttempt: number;
  failures: number;
}
export const emptyOutbox = (): Outbox => ({ events: [], nextAttempt: 0, failures: 0 });
export function prune(state: Outbox, now: number) {
  state.events = state.events.filter((e) => e.at >= now - OUTBOX_TTL && e.at <= now + 60_000);
  if (
    state.pending &&
    (state.pending.createdAt < now - OUTBOX_TTL ||
      state.pending.events.some((e) => e.at < now - OUTBOX_TTL))
  ) {
    delete state.pending;
    state.failures = 0;
    state.nextAttempt = 0;
  }
}
export function enqueue(state: Outbox, event: AnalyticsEvent) {
  state.events = [...state.events, event].slice(-MAX_QUEUED);
}
/** Select once; never append to an in-flight batch. The transactional lease
 * prevents cross-tab re-batching of events and unnecessary concurrent sends. */
export function lease(
  state: Outbox,
  now: number,
  force: boolean,
  identity: Pick<AnalyticsBatch, "deviceId" | "device">,
  id: string,
): PendingBatch | undefined {
  prune(state, now);
  if (state.nextAttempt > now) return;
  if (!state.pending && state.events.length) {
    state.pending = {
      version: 2,
      batchId: String(now) + "-" + id,
      createdAt: now,
      ...identity,
      events: state.events,
    };
    state.events = [];
  }
  if (!state.pending) return;
  // A tab disappearing mid-request leaves the same payload available for retry.
  state.nextAttempt = now + (force ? 120_000 : 5 * 60_000);
  return state.pending;
}
export function acknowledge(state: Outbox, id: string, now: number) {
  if (state.pending?.batchId !== id) return;
  delete state.pending;
  state.nextAttempt = now + 15 * 60_000;
  state.failures = 0;
}
export function failed(state: Outbox, id: string, now: number) {
  if (state.pending?.batchId !== id) return;
  state.failures = Math.min(7, state.failures + 1);
  state.nextAttempt = now + Math.min(60 * 60_000, 120_000 * 2 ** (state.failures - 1));
}

let opening: Promise<IDBDatabase> | undefined;
function database() {
  if (!opening) {
    opening = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("elcamoso-analytics-v2", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("outbox");
      req.onsuccess = () => {
        req.result.onversionchange = () => {
          req.result.close();
          opening = undefined;
        };
        resolve(req.result);
      };
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error("Analytics storage blocked"));
    }).catch((error) => {
      opening = undefined;
      throw error;
    });
  }
  return opening;
}
/** One read/write transaction per mutation, including lease and ack. */
export async function changeOutbox<T>(modify: (state: Outbox) => T): Promise<T> {
  const db = await database();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction("outbox", "readwrite");
    const store = tx.objectStore("outbox");
    const req = store.get("state");
    let result: T;
    req.onsuccess = () => {
      try {
        const state = (req.result as Outbox | undefined) ?? emptyOutbox();
        result = modify(state);
        store.put(state, "state");
      } catch {
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve(result);
    tx.onabort = tx.onerror = () => reject(tx.error ?? new Error("Analytics storage failed"));
  });
}
