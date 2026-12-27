import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CABIN_SETUP_KEY,
  canEditCabinSetups,
  clearCabinSetups,
  parseCabinSetup,
  parseCabinSetups,
  readCabinSetups,
  saveCabinSetup,
} from "./cabin-setups";

const valid = { volume: 0.4, cabinEq: { low: -2, mid: 0, high: 1.5 } };
const idle = { status: "idle", safetyMode: false, nativeCapture: { active: false } };

afterEach(() => vi.unstubAllGlobals());

describe("device-only cabin setups", () => {
  it("accepts exactly three named slots and copies only volume and EQ", () => {
    expect(
      parseCabinSetups(
        JSON.stringify({
          daily: { ...valid, profileId: "gt-v8", outputBoostDb: 6 },
          weekend: valid,
          night: valid,
          extra: valid,
        }),
      ),
    ).toEqual({ daily: valid, weekend: valid, night: valid });
  });

  it("discards corrupted or invalid fields, rather than inventing a volume", () => {
    for (const raw of [null, "{", "[]", "123", " ".repeat(4097)]) {
      expect(parseCabinSetups(raw)).toEqual({});
    }
    for (const bad of [NaN, Infinity, -1, 1.1, "0.5", null]) {
      expect(parseCabinSetup({ ...valid, volume: bad })).toBeUndefined();
    }
    expect(parseCabinSetup({ ...valid, cabinEq: { low: 0, mid: 0, high: 13 } })).toBeUndefined();
    expect(parseCabinSetup({ ...valid, cabinEq: { low: 0, high: 0 } })).toBeUndefined();
    expect(parseCabinSetups(JSON.stringify({ daily: valid, night: { volume: 0 } }))).toEqual({
      daily: valid,
    });
  });

  it("saves, replaces, removes and clears independently without other settings", () => {
    const data = new Map<string, string>([["other", "untouched"]]);
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => data.set(key, value),
        removeItem: (key: string) => data.delete(key),
      },
      dispatchEvent: vi.fn(),
    });
    expect(saveCabinSetup("daily", valid)).toBe(true);
    expect(saveCabinSetup("night", { ...valid, volume: 0 })).toBe(true);
    expect(saveCabinSetup("daily", { ...valid, volume: 0.2 })).toBe(true);
    expect(readCabinSetups()).toEqual({
      daily: { ...valid, volume: 0.2 },
      night: { ...valid, volume: 0 },
    });
    expect(saveCabinSetup("daily", undefined)).toBe(true);
    expect(readCabinSetups()).toEqual({ night: { ...valid, volume: 0 } });
    clearCabinSetups();
    expect(data.has(CABIN_SETUP_KEY)).toBe(false);
    expect(data.get("other")).toBe("untouched");
  });

  it("handles denied storage without claiming saved", () => {
    vi.stubGlobal("window", {
      get localStorage() {
        throw new Error("unavailable");
      },
    });
    expect(readCabinSetups()).toEqual({});
    expect(saveCabinSetup("daily", valid)).toBe(false);
    expect(() => clearCabinSetups()).not.toThrow();
  });

  it("blocks any active audio session, capture or moving safety state", () => {
    expect(canEditCabinSetups(idle)).toBe(true);
    expect(canEditCabinSetups({ ...idle, status: "error" })).toBe(false);
    for (const status of ["starting", "running", "suspended", "unknown"]) {
      expect(canEditCabinSetups({ ...idle, status })).toBe(false);
    }
    expect(canEditCabinSetups({ ...idle, safetyMode: true })).toBe(false);
    expect(canEditCabinSetups({ ...idle, nativeCapture: { active: true } })).toBe(false);
  });
});
