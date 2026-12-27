import { useEffect } from "react";
import { useSessionSelector } from "@/lib/store/session-store";
import { recordRecentSound } from "@/lib/sound/discovery";

/** Observe only actual active listening, never catalog mounts or passive selections. */
export function RecentSoundsBridge() {
  const { profileId, kind, status, driveOutputMode } = useSessionSelector((snap) => ({
    profileId: snap.profileId,
    kind: snap.kind,
    status: snap.status,
    driveOutputMode: snap.driveOutputMode,
  }));
  const silent = kind === "drive" && driveOutputMode === "capture";
  useEffect(() => {
    if (status === "running" && profileId && !silent && (kind === "drive" || kind === "audition")) {
      recordRecentSound(profileId);
    }
  }, [status, kind, profileId, silent]);
  return null;
}
