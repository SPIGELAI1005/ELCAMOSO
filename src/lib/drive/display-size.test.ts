import { describe, expect, it } from "vitest";
import { DRIVE_DISPLAY_SIZES, isDriveDisplayLocked, parseDriveDisplaySize } from "./display-size";

describe("Drive display size", () => {
  it("accepts only the preset values and safely falls back", () => {
    for (const size of DRIVE_DISPLAY_SIZES) expect(parseDriveDisplaySize(String(size))).toBe(size);
    for (const value of [null, "", "0", "999", "NaN", "1.25", "2x"]) {
      expect(parseDriveDisplaySize(value)).toBe(1);
    }
  });

  it("locks while a drive starts, runs, suspends, or captures in the background", () => {
    const snap = { kind: "drive", status: "idle", nativeCapture: { active: false } };
    expect(isDriveDisplayLocked(snap)).toBe(false);
    for (const status of ["starting", "running", "suspended"]) {
      expect(isDriveDisplayLocked({ ...snap, status })).toBe(true);
    }
    expect(isDriveDisplayLocked({ ...snap, nativeCapture: { active: true } })).toBe(true);
    expect(isDriveDisplayLocked({ ...snap, kind: "audition", status: "running" })).toBe(false);
  });
});
