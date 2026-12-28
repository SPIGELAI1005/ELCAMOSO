import type { Locale } from "@/lib/i18n";
import type { DriveState } from "@/lib/drive/model";
import type { CockpitSpeedAvailability } from "@/lib/drive/cockpit-model";

export type SignatureDriveId = "time-machine" | "zen-drive";

export function signatureDriveId(profileId: string): SignatureDriveId | null {
  if (profileId === "time-machine-eras") return "time-machine";
  return profileId === "time-machine" || profileId === "zen-drive" ? profileId : null;
}

const EDITION_START = Date.parse("2026-12-28T00:00:00+01:00");
const EDITION_END = Date.parse("2027-01-04T00:00:00+01:00");

/** Decorative edition, never an actual date, speed target, countdown or reward. */
export function isNewYearSignatureEdition(now: number): boolean {
  return now >= EDITION_START && now < EDITION_END;
}

const COPY = {
  en: {
    timeSubtitle: "Temporal chronograph",
    timeEdition: "2026 → 2027 · New Year edition",
    timeField: "Temporal flux",
    timeStill: "Resting",
    timeFlow: "In motion",
    timeChange: "Flux shifting",
    zenSubtitle: "Quiet horizon",
    zenEdition: "2027 · A quiet reset",
    zenField: "Atmosphere",
    zenStill: "Still air",
    zenFlow: "Gentle flow",
    zenChange: "Moving air",
    awaiting: "Ambient",
  },
  de: {
    timeSubtitle: "Zeit-Chronograph",
    timeEdition: "2026 → 2027 · Neujahrsedition",
    timeField: "Zeitfluss",
    timeStill: "In Ruhe",
    timeFlow: "In Bewegung",
    timeChange: "Im Wandel",
    zenSubtitle: "Stiller Horizont",
    zenEdition: "2027 · Ein ruhiger Neustart",
    zenField: "Atmosphäre",
    zenStill: "Stille Luft",
    zenFlow: "Sanfter Fluss",
    zenChange: "Bewegte Luft",
    awaiting: "Atmosphäre",
  },
  ro: {
    timeSubtitle: "Cronograf temporal",
    timeEdition: "2026 → 2027 · Ediție de Anul Nou",
    timeField: "Flux temporal",
    timeStill: "În repaus",
    timeFlow: "În mișcare",
    timeChange: "Flux în schimbare",
    zenSubtitle: "Orizont liniștit",
    zenEdition: "2027 · Un nou început liniștit",
    zenField: "Atmosferă",
    zenStill: "Aer liniștit",
    zenFlow: "Curgere lină",
    zenChange: "Aer în mișcare",
    awaiting: "Atmosferă",
  },
} as const;

export function signatureCopy(profileId: SignatureDriveId, locale: Locale) {
  const c = COPY[locale] ?? COPY.en;
  return profileId === "time-machine"
    ? {
        subtitle: c.timeSubtitle,
        edition: c.timeEdition,
        field: c.timeField,
        still: c.timeStill,
        flow: c.timeFlow,
        change: c.timeChange,
        awaiting: c.awaiting,
      }
    : {
        subtitle: c.zenSubtitle,
        edition: c.zenEdition,
        field: c.zenField,
        still: c.zenStill,
        flow: c.zenFlow,
        change: c.zenChange,
        awaiting: c.awaiting,
      };
}

function bounded(n: number) {
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0;
}

/** Qualitative sound character, not a fictional gear, target speed or driver state. */
export function signatureFlow(
  profileId: SignatureDriveId,
  locale: Locale,
  state: DriveState,
  availability: CockpitSpeedAvailability,
) {
  const copy = signatureCopy(profileId, locale);
  if ((availability !== "live" && availability !== "estimate") || !Number.isFinite(state.speed)) {
    return { label: copy.field, value: copy.awaiting, response: 0 };
  }
  const motion = bounded(state.speed / (110 / 3.6));
  const energy = Math.max(bounded(state.load), bounded(state.throttle), bounded(state.regen));
  const change = Math.abs(state.accelerationEstimated ?? state.acceleration);
  const still = state.speed < 0.6 && energy < 0.12;
  const changing = Number.isFinite(change) && change > 0.6;
  return {
    label: copy.field,
    value: still ? copy.still : changing ? copy.change : copy.flow,
    response: bounded(motion * 0.65 + energy * 0.35),
  };
}
