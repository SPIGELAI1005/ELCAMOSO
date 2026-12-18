import { useCallback, useEffect, useState } from "react";
import { getSession } from "@/lib/drive/session";
import {
  DRIVE_DISPLAY_SIZE_KEY,
  isDriveDisplayLocked,
  parseDriveDisplaySize,
  type DriveDisplaySize,
} from "@/lib/drive/display-size";

const CHANGE = "elcamoso:drive-display-size";
let lastPageSize: DriveDisplaySize | undefined;

function read(): DriveDisplaySize {
  try {
    return parseDriveDisplaySize(localStorage.getItem(DRIVE_DISPLAY_SIZE_KEY));
  } catch {
    return lastPageSize ?? 1;
  }
}

/** Display size is device-local and deliberately independent of audio settings and cloud sync. */
export function useDriveDisplaySize(locked: boolean) {
  const [size, setSize] = useState<DriveDisplaySize>(1);
  useEffect(() => {
    if (locked) {
      // Preserve the applied size on a client-side navigation during the same drive.
      setSize(lastPageSize ?? read());
      return;
    }
    const sync = () => {
      if (isDriveDisplayLocked(getSession().snapshot())) return;
      lastPageSize = read();
      setSize(lastPageSize);
    };
    const storage = (e: StorageEvent) => {
      if (e.key === DRIVE_DISPLAY_SIZE_KEY || e.key === null) sync();
    };
    sync();
    window.addEventListener("storage", storage);
    window.addEventListener(CHANGE, sync);
    return () => {
      window.removeEventListener("storage", storage);
      window.removeEventListener(CHANGE, sync);
    };
  }, [locked]);

  const changeSize = useCallback(
    (next: DriveDisplaySize) => {
      if (locked || isDriveDisplayLocked(getSession().snapshot())) return;
      lastPageSize = next;
      try {
        localStorage.setItem(DRIVE_DISPLAY_SIZE_KEY, String(next));
        window.dispatchEvent(new Event(CHANGE));
      } catch {
        // The control still works for the open page if the browser blocks storage.
      }
      setSize(next);
    },
    [locked],
  );
  return { size, changeSize };
}
