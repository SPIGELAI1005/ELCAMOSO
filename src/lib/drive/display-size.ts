export const DRIVE_DISPLAY_SIZES = [1, 1.2, 1.5, 2] as const;
export type DriveDisplaySize = (typeof DRIVE_DISPLAY_SIZES)[number];

export const DRIVE_DISPLAY_SIZE_KEY = "elcamoso.driveDisplaySize.v1";

export function parseDriveDisplaySize(value: string | null): DriveDisplaySize {
  return DRIVE_DISPLAY_SIZES.find((size) => String(size) === value) ?? 1;
}

export function isDriveDisplayLocked(snap: {
  kind: string;
  status: string;
  nativeCapture: { active: boolean };
}): boolean {
  return (
    snap.nativeCapture.active ||
    ((snap.kind === "drive" || snap.kind === "demo") &&
      ["starting", "running", "suspended"].includes(snap.status))
  );
}
