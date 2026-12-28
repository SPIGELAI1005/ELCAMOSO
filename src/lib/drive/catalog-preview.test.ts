import { afterEach, describe, expect, it, vi } from "vitest";

const engine = vi.hoisted(() => ({
  start: vi.fn(),
  stop: vi.fn(async () => undefined),
}));
vi.mock("@/lib/sound/engine-load", () => ({
  loadSoundEngine: async () =>
    class {
      start = engine.start;
      stop = engine.stop;
    },
  prefetchSoundEngine: vi.fn(),
}));
import { getSession } from "./session";

const tuning = { throttle: 1, response: 1, regen: 1 };

describe("parked catalog preview lifecycle", () => {
  afterEach(() => {
    getSession().stopCatalogPreview();
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("rejects admin-only and unknown profiles without creating a lease", async () => {
    const session = getSession();
    session.syncConfig({ profileId: "racing-v10", isAdmin: false });
    await session.previewCatalogProfile("caravan-carriage", 20, tuning, 1);
    await session.previewCatalogProfile("unknown", 20, tuning, 1);
    expect(session.snapshot().profileId).toBe("racing-v10");
    expect(session.isCatalogPreviewActive()).toBe(false);
    expect(engine.start).not.toHaveBeenCalled();
  });

  it("expires pending startup, restores latest authorized config, and cannot resurrect audio", async () => {
    vi.useFakeTimers();
    let finish!: () => void;
    engine.start.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const session = getSession();
    session.syncConfig({ profileId: "racing-v10", isAdmin: false });
    const starting = session.previewCatalogProfile("gt-v8", 60, tuning, 1);
    await vi.advanceTimersByTimeAsync(0);
    expect(engine.start).toHaveBeenCalledWith(
      expect.objectContaining({ id: "gt-v8" }),
      expect.anything(),
    );
    expect(session.snapshot()).toMatchObject({
      kind: "audition",
      status: "starting",
      profileId: "gt-v8",
    });
    session.syncConfig({ profileId: "american-muscle-v8", volume: 0.1 });
    expect(session.snapshot().profileId).toBe("gt-v8");
    // A repeat click cannot restart or extend a pending lease.
    await session.previewCatalogProfile("gt-v8", 20, tuning, 1);
    await vi.advanceTimersByTimeAsync(20000);
    expect(session.snapshot()).toMatchObject({
      kind: "idle",
      status: "idle",
      profileId: "american-muscle-v8",
    });
    finish();
    await starting;
    expect(engine.stop).toHaveBeenCalledOnce();
    expect(session.isCatalogPreviewActive()).toBe(false);
    expect(session.snapshot().status).toBe("idle");
  });
});
