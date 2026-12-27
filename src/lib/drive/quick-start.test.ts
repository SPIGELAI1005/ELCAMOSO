import { describe, expect, it, vi } from "vitest";
import { checkParkedGps, checkParkedMotion, classifyGpsAccuracy } from "./quick-start";

describe("parked GPS preflight", () => {
  it.each([
    [0, "ready"],
    [35, "ready"],
    [36, "weak"],
    [80, "weak"],
    [81, "unavailable"],
    [-1, "unavailable"],
    [NaN, "unavailable"],
  ] as const)("classifies accuracy %s as %s", (accuracy, status) => {
    expect(classifyGpsAccuracy(accuracy)).toBe(status);
  });
  it("returns only accuracy status, not coordinates or a drive record", async () => {
    const getCurrentPosition = vi.fn((success: PositionCallback) =>
      success({ coords: { accuracy: 5, latitude: 48, longitude: 11 } } as GeolocationPosition),
    );
    const result = await checkParkedGps({ getCurrentPosition } as unknown as Geolocation);
    expect(result).toBe("ready");
    expect(getCurrentPosition).toHaveBeenCalledOnce();
  });
  it.each([
    [1, "denied"],
    [2, "unavailable"],
    [3, "timeout"],
  ] as const)("classifies GPS error %s", async (code, expected) => {
    const getCurrentPosition = vi.fn((_success: PositionCallback, error: PositionErrorCallback) =>
      error({ code } as GeolocationPositionError),
    );
    expect(await checkParkedGps({ getCurrentPosition } as unknown as Geolocation)).toBe(expected);
  });
  it("handles missing API, synchronous browser failure and a stalled callback", async () => {
    expect(await checkParkedGps(undefined)).toBe("unavailable");
    const broken = {
      getCurrentPosition: () => {
        throw new Error("unsupported");
      },
    } as unknown as Geolocation;
    expect(await checkParkedGps(broken)).toBe("unavailable");
    vi.useFakeTimers();
    try {
      const result = checkParkedGps({ getCurrentPosition: vi.fn() } as unknown as Geolocation, 100);
      await vi.advanceTimersByTimeAsync(350);
      expect(await result).toBe("timeout");
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("parked motion preflight", () => {
  const target = () =>
    Object.assign(new EventTarget(), { DeviceMotionEvent: Event }) as unknown as Window;
  it("reports unavailable and denied without collecting readings", async () => {
    expect(await checkParkedMotion(async () => true, new EventTarget() as unknown as Window)).toBe(
      "unavailable",
    );
    expect(await checkParkedMotion(async () => false, target())).toBe("denied");
  });
  it("recognizes valid acceleration even when gravity axes are null, then removes the listener", async () => {
    const motionTarget = target();
    const remove = vi.spyOn(motionTarget, "removeEventListener");
    const pending = checkParkedMotion(async () => true, motionTarget);
    await Promise.resolve();
    const event = Object.assign(new Event("devicemotion"), {
      accelerationIncludingGravity: { x: null, y: null, z: null },
      acceleration: { x: 0, y: 0, z: 0 },
    });
    motionTarget.dispatchEvent(event);
    expect(await pending).toBe("ready");
    expect(remove).toHaveBeenCalledOnce();
  });
  it("times out when no real reading arrives", async () => {
    vi.useFakeTimers();
    try {
      const pending = checkParkedMotion(async () => true, target(), 100);
      await vi.advanceTimersByTimeAsync(100);
      expect(await pending).toBe("not-detected");
    } finally {
      vi.useRealTimers();
    }
  });
});
