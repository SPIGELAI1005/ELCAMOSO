import type { CabinEq } from "./types-extra";

export const CABIN_SETUP_KEY = "elcamoso.cabin-setups.v1";
export const CABIN_SETUP_EVENT = "elcamoso:cabin-setups";
export const CABIN_SETUP_IDS = ["daily", "weekend", "night"] as const;
export type CabinSetupId = (typeof CABIN_SETUP_IDS)[number];
export type CabinSetup = { volume: number; cabinEq: CabinEq };
export type CabinSetups = Partial<Record<CabinSetupId, CabinSetup>>;

function isNumber(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

export function parseCabinSetup(value: unknown): CabinSetup | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const { volume, cabinEq } = value as Record<string, unknown>;
  if (!isNumber(volume, 0, 1) || !cabinEq || typeof cabinEq !== "object" || Array.isArray(cabinEq))
    return;
  const { low, mid, high } = cabinEq as Record<string, unknown>;
  if (!isNumber(low, -12, 12) || !isNumber(mid, -12, 12) || !isNumber(high, -12, 12)) return;
  return { volume, cabinEq: { low, mid, high } };
}

export function parseCabinSetups(raw: string | null): CabinSetups {
  if (!raw || raw.length > 4096) return {};
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    const setups: CabinSetups = {};
    for (const id of CABIN_SETUP_IDS) {
      const setup = parseCabinSetup((value as Record<string, unknown>)[id]);
      if (setup) setups[id] = setup;
    }
    return setups;
  } catch {
    return {};
  }
}

export function readCabinSetups(): CabinSetups {
  if (typeof window === "undefined") return {};
  try {
    return parseCabinSetups(window.localStorage.getItem(CABIN_SETUP_KEY));
  } catch {
    return {};
  }
}

export function saveCabinSetup(id: CabinSetupId, value: CabinSetup | undefined): boolean {
  if (typeof window === "undefined" || !CABIN_SETUP_IDS.includes(id)) return false;
  try {
    const setups = parseCabinSetups(window.localStorage.getItem(CABIN_SETUP_KEY));
    if (value === undefined) delete setups[id];
    else {
      const setup = parseCabinSetup(value);
      if (!setup) return false;
      setups[id] = setup;
    }
    if (Object.keys(setups).length)
      window.localStorage.setItem(CABIN_SETUP_KEY, JSON.stringify(setups));
    else window.localStorage.removeItem(CABIN_SETUP_KEY);
    window.dispatchEvent(new Event(CABIN_SETUP_EVENT));
    return true;
  } catch {
    return false;
  }
}

export function clearCabinSetups(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(CABIN_SETUP_KEY);
    window.dispatchEvent(new Event(CABIN_SETUP_EVENT));
  } catch {
    // Storage unavailable.
  }
}

/** No applying while an audio session or native capture is active, even at zero speed. */
export function canEditCabinSetups(snapshot: {
  status: string;
  safetyMode: boolean;
  nativeCapture: { active: boolean };
}): boolean {
  return !snapshot.nativeCapture.active && !snapshot.safetyMode && snapshot.status === "idle";
}
