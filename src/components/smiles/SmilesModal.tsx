import { X } from "lucide-react";
import { UiIcon } from "@/components/ui/ui-icon";
import { Link } from "@tanstack/react-router";

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { SmilesCard } from "@/components/smiles/SmilesCard";
import type { JourneySummary } from "@/lib/journey/types";
import { getProfile } from "@/lib/sound/profiles";

/** Centered pop-up with the Smiles per Mile card, shown right after STOP. */
export function SmilesModal({
  journey,
  onClose,
  onOpenDriveSound,
}: {
  journey: JourneySummary | null;
  onClose: () => void;
  /** Opens the "Your drive has a sound" view on the Drive page. */
  onOpenDriveSound?: (journeyId: string) => void;
}) {
  const p = journey ? getProfile(journey.profileId) : null;
  return (
    <Dialog open={Boolean(journey)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        data-testid="smiles-modal"
        hideClose
        className="z-[200] max-h-[92dvh] w-[calc(100vw-1.5rem)] max-w-xl gap-3 overflow-y-auto rounded-[32px] border-white/10 bg-black/60 p-3 backdrop-blur-2xl sm:p-4"
      >
        <DialogTitle className="sr-only">Smiles per Mile</DialogTitle>
        <DialogDescription className="sr-only">
          Summary of the drive you just finished.
        </DialogDescription>
        {journey && p ? (
          <>
            <SmilesCard
              journeyId={journey.id}
              profileId={journey.profileId}
              profileName={p.name}
              category={p.category}
              distanceM={journey.distanceM ?? 0}
              durationMs={journey.durationMs}
              completedAt={journey.createdAt + journey.durationMs}
              trace={null}
              closeControl={
                <DialogClose
                  aria-label="Close Smiles per Mile"
                  className="-mr-1 inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-white/20 text-foreground/75 transition-colors hover:border-white/40 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <UiIcon icon={X} className="size-[18px]" />
                </DialogClose>
              }
              live={journey.smiles}
            />
            <div className="grid gap-2 sm:grid-cols-2">
              {onOpenDriveSound ? (
                <button
                  type="button"
                  onClick={() => onOpenDriveSound(journey.id)}
                  className="flex h-12 items-center justify-center rounded-full border border-white/20 text-[10px] tracking-[0.22em] text-foreground/85 uppercase"
                >
                  Your drive has a sound
                </button>
              ) : null}
              <Link
                to="/journeys/$journeyId"
                params={{ journeyId: journey.id }}
                onClick={onClose}
                className="flex h-12 items-center justify-center rounded-full border border-white/20 text-[10px] tracking-[0.22em] text-foreground/85 uppercase"
              >
                View full summary
              </Link>
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
