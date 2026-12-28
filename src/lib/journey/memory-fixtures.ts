import type { JourneyTraceV1 } from "../journey-trace/types";
import type { JourneySummary } from "./types";

/** Synthetic coordinate-free examples; never real driving records. */
export function memoryTrace(
  id: string,
  startedAt: number,
  status: JourneyTraceV1["status"] = "complete",
): JourneyTraceV1 {
  const durationMs = 120000;
  return {
    version: 1,
    journeyId: id,
    startedAt,
    endedAt: status === "recording" ? null : startedAt + durationMs,
    durationMs,
    status,
    outputMode: "capture",
    captureProfileId: "gt-v8",
    samples: [0, 1000, 119000].map((t) => ({
      t,
      speedKmh: 20,
      acceleration: 0,
      longitudinalAccel: 0,
      jerk: 0,
      driverDemandEstimate: 0.1,
      regenEstimate: 0,
      movementConfidence: 1,
      sourceQuality: 1,
      primarySource: "phone",
    })),
    gaps: [],
    semanticEvents: [],
    summary: {
      sampleCount: 3,
      durationMs,
      distanceM: 600,
      meanSpeedKmh: 20,
      maxSpeedKmh: 20,
      movingShare: 1,
      gapCount: 0,
      gapMs: 0,
      primarySource: "phone",
      endedUnexpectedly: status === "incomplete",
      browserPaused: false,
    },
  };
}

export function memorySummary(id: string, createdAt: number, song = false): JourneySummary {
  return {
    id,
    createdAt,
    durationMs: 120000,
    distanceM: 600,
    profileId: "gt-v8",
    experienceKind: "engine",
    experienceName: "GT V8",
    symphonyPackId: "symphony-cinematic-rock",
    seed: 1,
    energyTimeline: [
      { t: 0, energy: 0.2 },
      { t: 120, energy: 0.2 },
    ],
    semanticEvents: [],
    gearChanges: [],
    energyPeaks: [],
    cruisePeriods: [],
    regenPeriods: [],
    arrangementTimeline: [],
    dna: {
      energy: 0.2,
      flow: 0.4,
      rhythm: 0.3,
      variation: 0.2,
      regen: 0.1,
      archetype: "Quiet Glide",
    },
    song: song
      ? {
          title: "Synthetic Drive Song",
          symphonyPackId: "symphony-cinematic-rock",
          seed: 1,
          durationSec: 120,
          format: "audio/wav",
          sections: [
            {
              chapter: "INTRO",
              sourceStartSec: 0,
              sourceEndSec: 120,
              songStartSec: 0,
              songEndSec: 120,
              intensity: 0.2,
            },
          ],
        }
      : null,
    reel: null,
    shareId: null,
  };
}
