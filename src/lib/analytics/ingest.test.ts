import { describe, expect, it, vi } from "vitest";
import { cleanEvent, MAX_BATCH_BYTES } from "./events";
import { boundedJson, modernBatch, persistBatch, batchPath } from "./ingest";
import { acknowledge, emptyOutbox, enqueue, failed, lease, OUTBOX_TTL } from "./outbox";

const id = "32c4d2ec-a7d1-4f07-9212-abae615b5924";
const identity = { deviceId: "device-123", device: "tesla" as const };
describe("acknowledged analytics", () => {
  it("uses an immutable lease through rejection, reload and later events", () => {
    const now = Date.now();
    const s = emptyOutbox();
    enqueue(s, { t: "session_start", at: now });
    const first = lease(s, now, false, identity, id)!;
    enqueue(s, { t: "drive_end", at: now + 1 });
    expect(lease(s, now + 1, true, identity, id)).toBeUndefined();
    failed(s, first.batchId, now);
    const reloaded = JSON.parse(JSON.stringify(s));
    expect(lease(reloaded, now + 119_999, true, identity, id)).toBeUndefined();
    expect(lease(reloaded, now + 120_000, true, identity, "different")).toEqual(first);
    acknowledge(reloaded, "wrong", now);
    expect(reloaded.pending).toEqual(first);
    acknowledge(reloaded, first.batchId, now + 120_000);
    expect(reloaded.pending).toBeUndefined();
    expect(reloaded.events).toHaveLength(1);
  });
  it("expires old queues and bounds outstanding events", () => {
    const now = Date.now();
    const s = emptyOutbox();
    for (let n = 0; n < 400; n++) enqueue(s, { t: "session_start", at: now });
    expect(s.events).toHaveLength(200);
    expect(lease(s, now + OUTBOX_TTL + 1, false, identity, id)).toBeUndefined();
    expect(s.events).toHaveLength(0);
  });
  it("only keeps known public labels and bounded aggregate values", () => {
    const at = Date.now();
    expect(cleanEvent({ t: "session_start", at, p: { path: "/s/private-secret" } })?.p).toEqual({
      path: "other",
    });
    expect(
      cleanEvent({ t: "client_error", at, p: { msg: "private token=secret", kind: "raw" } })?.p,
    ).toEqual({ msg: "JavaScript" });
    expect(
      cleanEvent({
        t: "drive_end",
        at,
        p: { km: -5, durationMs: 2000, profileId: "user-secret", lat: 10 },
      })?.p,
    ).toEqual({ durationMs: 2000 });
    expect(
      cleanEvent({ t: "smiles_shown", at, p: { profileId: "caravan-carriage" } })?.p,
    ).toMatchObject({ test: true });
  });
  it("enforces streamed bytes before JSON parse", async () => {
    const req = new Request("https://example.test/api/analytics", {
      method: "POST",
      body: "x".repeat(MAX_BATCH_BYTES + 1),
    });
    await expect(boundedJson(req)).rejects.toThrow("too large");
    await expect(
      boundedJson(
        new Request("https://example.test/api/analytics", { method: "POST", body: '{"ok":true}' }),
      ),
    ).resolves.toEqual({ ok: true });
  });
  it("acks a lost-response retry exactly once, refusing mismatched content", async () => {
    const now = Date.now();
    const s = emptyOutbox();
    enqueue(s, { t: "session_start", at: now });
    const batch = modernBatch(lease(s, now, false, identity, id))!;
    const blobs = new Map<string, string>();
    const store = {
      create: vi.fn(async (path: string, value: string) => {
        if (blobs.has(path)) throw Error("already exists");
        blobs.set(path, value);
        throw Error("lost reply after storage");
      }),
      read: vi.fn(async (path: string) => JSON.parse(blobs.get(path)!)),
    };
    expect(await persistBatch(store, batch)).toEqual({
      ok: true,
      batchId: batch.batchId,
      events: 1,
    });
    expect(await persistBatch(store, batch)).toMatchObject({ batchId: batch.batchId });
    expect(blobs.size).toBe(1);
    expect(blobs.has(batchPath(batch))).toBe(true);
    await expect(persistBatch(store, { ...batch, device: "phone" })).rejects.toThrow("Unconfirmed");
    expect(modernBatch({ ...batch, createdAt: now - 1 })).toBeNull();
  });
});
