import { formatSpeed } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { createSeoHeadFromPath } from "@/lib/seo";
import { listTraces, getTrace, type DriveTrace } from "@/lib/drive/traces";
import { getSession } from "@/lib/drive/session";
import { useSessionStore } from "@/lib/store/session-store";
import { useSettings } from "@/lib/drive/useSettings";
import { allProfiles } from "@/lib/sound/profiles";
import { downloadBlob, renderToAudio } from "@/lib/sound/render";
import { aiCopyFor } from "@/lib/cloud/ai-copy";
import { coarseCoachInput } from "@/lib/cloud/ai-contract";
import { coachCopy } from "@/lib/cloud/store";
import { driveCoachFn } from "@/lib/cloud/server-fns";

export const Route = createFileRoute("/replay")({
  component: Replay,
  head: () => createSeoHeadFromPath("/replay"),
});

function Replay() {
  const { settings, update } = useSettings();
  const aiCopy = aiCopyFor(settings.language);
  const snap = useSessionStore();
  const [traces, setTraces] = useState<DriveTrace[]>([]);
  const [coach, setCoach] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [coachBusy, setCoachBusy] = useState(false);

  useEffect(() => {
    void listTraces().then(setTraces);
  }, [snap.lastTraceId]);

  const play = async (id: string) => {
    const trace = await getTrace(id);
    if (trace) await getSession().startReplay(trace);
  };

  const exportClip = async (trace: DriveTrace) => {
    setBusy(true);
    try {
      const blob = await renderToAudio({ profileId: settings.profileId, trace });
      downloadBlob(blob, `elcamoso-${trace.id}.wav`);
    } finally {
      setBusy(false);
    }
  };

  const askCoach = async (trace: DriveTrace, cloud = false) => {
    if (coachBusy) return;
    const local = coachCopy(trace.aggregates);
    setCoach(`${local.summary} ${local.suggestion} ${aiCopy.coachLocal}`);
    if (!cloud) return;
    setCoachBusy(true);
    try {
      const result = await driveCoachFn({
        data: { aggregates: coarseCoachInput(trace.aggregates), allowCloudAi: true },
      });
      setCoach(
        `${local.summary} ${result.suggestion ?? local.suggestion} ${result.source === "ai" ? aiCopy.coachAi : aiCopy.replayFallback}`,
      );
    } catch {
      setCoach(`${local.summary} ${local.suggestion} ${aiCopy.replayFallback}`);
    } finally {
      setCoachBusy(false);
    }
  };

  return (
    <main className="min-h-screen">
      <div className="mx-auto w-full max-w-2xl px-6 pt-16 pb-28 sm:px-10">
        <h1 className="text-3xl font-light">Drive recordings</h1>
        <p className="mt-3 text-sm text-muted-foreground">{aiCopy.replayHelp}</p>

        {!traces.length ? (
          <p className="mt-12 text-sm text-muted-foreground">
            No recordings yet. Finish a drive first.
          </p>
        ) : (
          <ul className="mt-12 divide-y divide-border border-y border-border">
            {traces.map((trace) => (
              <li key={trace.id} className="flex flex-wrap items-center gap-4 py-6">
                <div className="min-w-0 flex-1">
                  <p className="text-lg font-light">{new Date(trace.startedAt).toLocaleString()}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {Math.round(trace.durationMs / 1000)}s · peak{" "}
                    {(() => {
                      const s = formatSpeed(
                        trace.aggregates.maxSpeedMps,
                        settings.units,
                        settings.language,
                      );
                      return `${s.text} ${s.unit}`;
                    })()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void play(trace.id)}
                  className="h-11 rounded-full border border-border px-5 text-[11px] tracking-[0.2em] uppercase"
                >
                  Replay
                </button>
                <button
                  type="button"
                  onClick={() => void exportClip(trace)}
                  disabled={busy}
                  className="h-11 rounded-full border border-border px-5 text-[11px] tracking-[0.2em] uppercase"
                >
                  Clip
                </button>
                <button
                  type="button"
                  onClick={() => void askCoach(trace)}
                  disabled={coachBusy}
                  className="h-11 rounded-full border border-border px-5 text-[11px] tracking-[0.2em] uppercase"
                >
                  Coach
                </button>
                <button
                  type="button"
                  disabled={coachBusy}
                  onClick={() => void askCoach(trace, true)}
                  className="h-11 rounded-full border border-border px-5 text-[11px] tracking-[0.2em] uppercase disabled:opacity-40"
                >
                  {coachBusy ? aiCopy.refining : aiCopy.refine}
                </button>
              </li>
            ))}
          </ul>
        )}

        {snap.kind === "replay" ? (
          <button
            type="button"
            onClick={() => getSession().stop()}
            className="mt-8 h-12 rounded-full bg-primary px-8 text-xs tracking-[0.2em] text-primary-foreground uppercase"
          >
            Stop replay
          </button>
        ) : null}

        {coach ? <p className="mt-8 text-sm text-muted-foreground">{coach}</p> : null}

        <label className="mt-12 flex items-start gap-3 text-sm text-muted-foreground">
          <input
            type="checkbox"
            checked={settings.includeDriveHistory}
            onChange={(e) => update({ includeDriveHistory: e.target.checked })}
            className="mt-1 h-4 w-4 accent-foreground"
          />
          {aiCopy.historyHelp}
        </label>

        <Link
          to="/drive"
          className="mt-10 inline-block text-[11px] tracking-[0.2em] text-muted-foreground uppercase"
        >
          Back to Drive
        </Link>
      </div>
    </main>
  );
}
