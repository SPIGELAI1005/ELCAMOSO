import { useEffect, useState } from "react";
import { readRecentSounds, RECENT_SOUNDS_EVENT } from "./discovery";

export function useRecentSounds() {
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => {
    const sync = () => setRecent(readRecentSounds());
    sync();
    window.addEventListener(RECENT_SOUNDS_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(RECENT_SOUNDS_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return recent;
}
