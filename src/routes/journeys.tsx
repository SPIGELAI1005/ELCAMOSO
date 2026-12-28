import { profileDisplayName } from "@/lib/sound/profile-display-name";
import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, Pencil, Search, Star } from "lucide-react";
import { createSeoHeadFromPath } from "@/lib/seo";
import { listJourneys, type JourneySummary } from "@/lib/journey";
import { getJourneyRepository, type JourneyTraceV1 } from "@/lib/journey-trace";
import { canEditCabinSetups } from "@/lib/drive/cabin-setups";
import { getSession } from "@/lib/drive/session";
import { useSessionSelector } from "@/lib/store/session-store";
import { useSettings } from "@/lib/drive/useSettings";
import { memoryCopy } from "@/lib/journey/memory-copy";
import {
  combineMemories,
  filterMemories,
  readMemoryLabels,
  pruneMemoryLabels,
  saveMemoryLabel,
  MEMORY_KEY,
  MEMORY_EVENT,
  MAX_MEMORY_TITLE,
  type Memory,
  type MemoryFilter,
  type MemoryLabels,
} from "@/lib/journey/memories";

export const Route = createFileRoute("/journeys")({
  component: JourneysPage,
  head: () => createSeoHeadFromPath("/journeys"),
});

const filters: MemoryFilter[] = [
  "all",
  "favorites",
  "traces",
  "songs",
  "engine",
  "symphony",
  "world",
  "fusion",
];

function JourneysPage() {
  const { settings } = useSettings();
  const c = memoryCopy[settings.language];
  const { parked } = useSessionSelector((snap) => ({ parked: canEditCabinSetups(snap) }));
  const [summaries, setSummaries] = useState<JourneySummary[]>([]);
  const [traces, setTraces] = useState<JourneyTraceV1[]>([]);
  const [labels, setLabels] = useState<MemoryLabels>(new Map());
  const [filter, setFilter] = useState<MemoryFilter>("all");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [loadError, setLoadError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [saveError, setSaveError] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void Promise.allSettled([
      listJourneys(),
      getJourneyRepository().listJourneys({ strict: true }),
    ]).then(([a, b]) => {
      if (!active) return;
      const ok = a.status === "fulfilled" && b.status === "fulfilled";
      if (a.status === "fulfilled") setSummaries(a.value);
      if (b.status === "fulfilled") setTraces(b.value);
      if (a.status === "fulfilled" && b.status === "fulfilled") {
        pruneMemoryLabels(
          new Set([...a.value.map((j) => j.id), ...b.value.map((t) => t.journeyId)]),
        );
      }
      setLoadError(!ok);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [retry]);

  useEffect(() => {
    const sync = () => setLabels(readMemoryLabels());
    const storage = (e: StorageEvent) => {
      if (!e.key || e.key === MEMORY_KEY) sync();
    };
    sync();
    window.addEventListener(MEMORY_EVENT, sync);
    window.addEventListener("storage", storage);
    return () => {
      window.removeEventListener(MEMORY_EVENT, sync);
      window.removeEventListener("storage", storage);
    };
  }, []);

  useEffect(() => {
    if (!parked) setEditing(null);
  }, [parked]);
  const memories = useMemo(() => combineMemories(summaries, traces), [summaries, traces]);
  const date = (m: Memory) =>
    m.date
      ? new Intl.DateTimeFormat(settings.language, {
          dateStyle: "long",
          timeStyle: "short",
        }).format(m.date)
      : c.unknownDate;
  const source = (m: Memory) =>
    m.summary
      ? profileDisplayName(m.summary.experienceName)
      : m.trace?.outputMode === "live-and-capture"
        ? c.liveCapture
        : c.capture;
  const filtered = filterMemories(
    memories,
    labels,
    filter,
    query,
    (m) => source(m) + " " + date(m),
  );
  const updateLabel = (id: string, patch: { title?: string; favorite?: boolean }) => {
    if (!canEditCabinSetups(getSession().snapshot())) return false;
    const ok = saveMemoryLabel(id, patch);
    setSaveError(!ok);
    return ok;
  };

  return (
    <main className="mx-auto min-h-screen w-full max-w-3xl px-6 pt-8 pb-24 sm:px-10">
      <p className="text-[10px] tracking-[0.32em] text-muted-foreground uppercase">{c.title}</p>
      <h1 className="mt-4 text-4xl font-light tracking-tight sm:text-5xl">{c.headline}</h1>
      <p className="mt-4 max-w-xl text-lg text-muted-foreground">{c.description}</p>
      <p className="mt-2 text-xs text-muted-foreground">{c.privacy}</p>
      {!parked ? (
        <div className="mt-10 rounded-2xl border border-border p-6">
          <p>{c.parked}</p>
          <Link to="/drive" className="mt-4 inline-flex min-h-11 items-center underline">
            {c.drive}
          </Link>
        </div>
      ) : (
        <>
          <label className="mt-8 flex min-h-12 items-center gap-3 rounded-full border border-border px-4">
            <Search aria-hidden="true" size={18} />
            <input
              aria-label={c.search}
              placeholder={c.search}
              value={query}
              maxLength={128}
              onChange={(e) => setQuery(e.target.value)}
              className="min-w-0 flex-1 bg-transparent py-3 outline-none"
            />
          </label>
          <div className="mt-4 flex flex-wrap gap-2">
            {filters.map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={f === filter}
                onClick={() => setFilter(f)}
                className={`min-h-11 rounded-full border px-4 text-xs ${f === filter ? "border-foreground text-foreground" : "border-border text-muted-foreground"}`}
              >
                {c[f]}
              </button>
            ))}
          </div>
          {loading && (
            <p className="mt-10 text-sm text-muted-foreground" role="status">
              {c.loading}
            </p>
          )}
          {loadError && (
            <p role="status" className="mt-6 text-sm">
              {c.unavailable}{" "}
              <button
                type="button"
                className="min-h-11 underline"
                onClick={() => setRetry((n) => n + 1)}
              >
                {c.retry}
              </button>
            </p>
          )}
          {saveError && (
            <p role="alert" className="mt-4 text-sm">
              {c.failed}
            </p>
          )}
          {!loading && !loadError && !filtered.length && (
            <div className="mt-10 rounded-2xl border border-border p-6 text-muted-foreground">
              <p>{memories.length ? c.noMatch : c.empty}</p>
              {memories.length ? (
                <button
                  type="button"
                  className="mt-2 min-h-11 underline"
                  onClick={() => {
                    setFilter("all");
                    setQuery("");
                  }}
                >
                  {c.clear}
                </button>
              ) : (
                <Link to="/drive" className="mt-2 inline-flex min-h-11 items-center underline">
                  {c.drive}
                </Link>
              )}
            </div>
          )}
          <ul className="mt-8 space-y-3">
            {filtered.map((m) => {
              const label = labels.get(m.id);
              const status =
                m.trace?.status === "incomplete"
                  ? m.trace.summary.endedUnexpectedly
                    ? c.recovered
                    : c.incomplete
                  : null;
              const heading = label?.title || source(m);
              return (
                <li
                  key={m.id}
                  data-testid="memory-card"
                  className="min-w-0 rounded-2xl border border-border p-5"
                >
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-muted-foreground">
                        {date(m)} · {Math.max(1, Math.round(m.durationMs / 60000))} {c.min}
                      </p>
                      <h2 className="mt-2 break-words text-xl font-light">{heading}</h2>
                      {label?.title && (
                        <p className="mt-1 break-words text-sm text-muted-foreground">
                          {source(m)}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label={label?.favorite ? c.unfavorite : c.favorite}
                      aria-pressed={Boolean(label?.favorite)}
                      onClick={() => updateLabel(m.id, { favorite: !labels.get(m.id)?.favorite })}
                      className="flex size-11 shrink-0 items-center justify-center rounded-full border border-border"
                    >
                      <Star
                        aria-hidden="true"
                        size={19}
                        fill={label?.favorite ? "currentColor" : "none"}
                      />
                    </button>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 text-xs text-muted-foreground">
                    {m.trace && (
                      <span className="rounded-full border border-border px-3 py-1">
                        {m.trace.outputMode === "live-and-capture" ? c.liveCapture : c.capture}
                      </span>
                    )}
                    {status && (
                      <span className="rounded-full border border-border px-3 py-1">{status}</span>
                    )}
                    {m.summary?.song && (
                      <span className="max-w-full break-words rounded-full border border-border px-3 py-1">
                        {c.song}: {m.summary.song.title}
                      </span>
                    )}
                  </div>
                  {editing === m.id ? (
                    <form
                      className="mt-4 space-y-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (updateLabel(m.id, { title })) setEditing(null);
                      }}
                    >
                      <label className="block text-xs text-muted-foreground" htmlFor="memory-title">
                        {c.name}
                      </label>
                      <input
                        id="memory-title"
                        maxLength={MAX_MEMORY_TITLE}
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        className="h-12 w-full rounded-lg border border-border bg-transparent px-3"
                      />
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          className="min-h-11 rounded-full bg-foreground px-5 text-sm text-background"
                        >
                          {c.save}
                        </button>
                        <button
                          type="button"
                          className="min-h-11 px-4 text-sm"
                          onClick={() => setEditing(null)}
                        >
                          {c.cancel}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!canEditCabinSetups(getSession().snapshot())) return;
                          setTitle(label?.title ?? "");
                          setEditing(m.id);
                        }}
                        className="inline-flex min-h-11 items-center gap-2 text-xs text-muted-foreground"
                      >
                        <Pencil size={14} aria-hidden="true" />
                        {c.rename}
                      </button>
                      <Link
                        to="/journeys/$journeyId"
                        params={{ journeyId: m.id }}
                        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-4 text-xs"
                      >
                        {c.open}
                        <ArrowUpRight size={15} aria-hidden="true" />
                      </Link>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </main>
  );
}
