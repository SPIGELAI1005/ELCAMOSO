import { describe, expect, it, vi } from "vitest";
import { PlaybackObserver } from "./playback";
import { addBatch, cleanEvent, mergeDays, type AnalyticsEvent, type DayAggregate } from "./events";
const drive = (clockMs: number) => ({ profileId: "racing-v10", kind: "drive" as const, clockMs });
const preview = (clockMs: number) => ({ profileId: "gt-v8", kind: "audition" as const, clockMs });
describe("browser playback analytics", () => {
  it("counts advancing audio only; separates Drive and audition, stops on mute or pause", () => {
    const emit = vi.fn();
    const observer = new PlaybackObserver(emit);
    observer.observe(null, 0);
    observer.observe(drive(0), 0);
    observer.observe(drive(0), 1000);
    expect(emit).not.toHaveBeenCalled();
    observer.observe(drive(500), 2000);
    observer.observe(drive(1500), 3000);
    observer.observe(null, 3001);
    observer.observe(preview(20), 4000);
    observer.observe(preview(1020), 5000);
    observer.observe(null, 5001);
    expect(emit.mock.calls).toEqual([
      ["playback_start", { profileId: "racing-v10", kind: "drive" }],
      ["playback_time", { profileId: "racing-v10", kind: "drive", ms: 1500 }],
      ["playback_end", { profileId: "racing-v10", kind: "drive", ms: 1500, complete: true }],
      ["playback_start", { profileId: "gt-v8", kind: "audition" }],
      ["playback_time", { profileId: "gt-v8", kind: "audition", ms: 1000 }],
      ["playback_end", { profileId: "gt-v8", kind: "audition", ms: 1000, complete: true }],
    ]);
  });
  it("checkpoints long renders without double-counting, never infers missed wall time", () => {
    const at = Date.now();
    const events: AnalyticsEvent[] = [];
    const observer = new PlaybackObserver((t, p) => {
      const event = cleanEvent({ t, at, p });
      if (event) events.push(event);
    });
    for (let ms = 0; ms <= 61000; ms += 1000) observer.observe(drive(ms), ms);
    observer.observe(drive(200000), 200000); // sleep/background gap
    observer.observe(drive(201000), 201000);
    observer.observe(null, 201001);
    const days = new Map<string, DayAggregate>();
    addBatch(days, { deviceId: "test-device", device: "tesla", events });
    const total = mergeDays([...days.values()]);
    expect(total.drivePlaybackMs["racing-v10"]).toBe(62000);
    expect(total.drivePlaybackStarts["racing-v10"]).toBe(1);
    expect(total.driveShortSegments).toEqual({});
    expect(total.listenMs).toEqual({});
  });
  it("discards unsent duration on consent withdrawal and rejects unknown custom labels", () => {
    const emit = vi.fn();
    const observer = new PlaybackObserver(emit);
    observer.observe(drive(0), 0);
    observer.observe(drive(500), 1000);
    observer.discard();
    observer.finish();
    expect(emit).toHaveBeenCalledTimes(1);
    expect(
      cleanEvent({
        t: "playback_start",
        at: Date.now(),
        p: { profileId: "secret-custom-name", kind: "drive" },
      }),
    ).toBeNull();
    expect(
      cleanEvent({
        t: "playback_time",
        at: Date.now(),
        p: { profileId: "racing-v10", kind: "drive", ms: -1 },
      }),
    ).toBeNull();
  });
});
