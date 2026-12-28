import type { JourneySummary, JourneyExperienceKind } from "./types";
import type { JourneyTraceV1 } from "../journey-trace/types";

export const MEMORY_KEY = "elcamoso.journey-memories.v1";
export const MEMORY_EVENT = "elcamoso:journey-memories";
const MAX_MEMORIES = 80;
export const MAX_MEMORY_TITLE = 64;
export type MemoryLabel = { title: string; favorite: boolean };
export type MemoryLabels = Map<string, MemoryLabel>;
export type Memory = {
  id: string;
  date: number;
  durationMs: number;
  summary?: JourneySummary;
  trace?: JourneyTraceV1;
};
export type MemoryFilter = "all" | "favorites" | "songs" | "traces" | JourneyExperienceKind;

const validId = (id: unknown): id is string =>
  typeof id === "string" && id.length > 0 && id.length <= 128;
export function normalizeMemoryTitle(title: string): string {
  return Array.from(title, (c) => (c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127 ? " " : c))
    .join("")
    .trim()
    .slice(0, MAX_MEMORY_TITLE);
}
export function parseMemoryLabels(raw: string | null): MemoryLabels {
  const labels: MemoryLabels = new Map();
  if (!raw || raw.length > 65536) return labels;
  try {
    const rows: unknown = JSON.parse(raw);
    if (!Array.isArray(rows)) return labels;
    for (const row of rows.slice(0, MAX_MEMORIES)) {
      if (!Array.isArray(row) || !validId(row[0]) || !row[1] || typeof row[1] !== "object")
        continue;
      const title = typeof row[1].title === "string" ? normalizeMemoryTitle(row[1].title) : "";
      const favorite = row[1].favorite === true;
      if (title || favorite) labels.set(row[0], { title, favorite });
    }
  } catch {
    // Invalid local metadata must not affect captured journeys.
  }
  return labels;
}
export function readMemoryLabels(): MemoryLabels {
  try {
    return parseMemoryLabels(window.localStorage.getItem(MEMORY_KEY));
  } catch {
    return new Map();
  }
}
function persist(labels: MemoryLabels): boolean {
  try {
    const rows = [...labels].slice(-MAX_MEMORIES);
    if (rows.length) window.localStorage.setItem(MEMORY_KEY, JSON.stringify(rows));
    else window.localStorage.removeItem(MEMORY_KEY);
    window.dispatchEvent(new Event(MEMORY_EVENT));
    return true;
  } catch {
    return false;
  }
}
export function saveMemoryLabel(id: string, patch: Partial<MemoryLabel>): boolean {
  if (!validId(id)) return false;
  const labels = readMemoryLabels();
  const next = { title: "", favorite: false, ...labels.get(id), ...patch };
  const title = normalizeMemoryTitle(next.title);
  labels.delete(id);
  if (title || next.favorite) labels.set(id, { title, favorite: next.favorite === true });
  return persist(labels);
}
export function removeMemoryLabel(id: string): void {
  const labels = readMemoryLabels();
  if (labels.delete(id)) persist(labels);
}
/** Only call after successful reads of both underlying collections. */
export function pruneMemoryLabels(ids: ReadonlySet<string>): void {
  const labels = readMemoryLabels();
  const before = labels.size;
  for (const id of labels.keys()) if (!ids.has(id)) labels.delete(id);
  if (before !== labels.size) persist(labels);
}
export function clearMemoryLabels(): void {
  persist(new Map());
}

function validDate(value: number): number {
  return Number.isFinite(value) && value > 0 && value <= 8.64e15 ? value : 0;
}
function validDuration(value: number): number {
  return Number.isFinite(value) && value >= 0 ? value : 0;
}
export function combineMemories(summaries: JourneySummary[], traces: JourneyTraceV1[]): Memory[] {
  const result = new Map<string, Memory>();
  const recording = new Set(traces.filter((t) => t.status === "recording").map((t) => t.journeyId));
  for (const summary of summaries) {
    if (!validId(summary.id) || recording.has(summary.id)) continue;
    result.set(summary.id, {
      id: summary.id,
      date: validDate(summary.createdAt),
      durationMs: validDuration(summary.durationMs),
      summary,
    });
  }
  for (const trace of traces) {
    if (!validId(trace.journeyId) || trace.status === "recording") continue;
    const existing = result.get(trace.journeyId);
    result.set(trace.journeyId, {
      ...existing,
      id: trace.journeyId,
      date: validDate(trace.startedAt) || existing?.date || 0,
      durationMs: validDuration(trace.durationMs) || existing?.durationMs || 0,
      trace,
    });
  }
  return [...result.values()].sort((a, b) => b.date - a.date || a.id.localeCompare(b.id));
}
export function filterMemories(
  memories: Memory[],
  labels: MemoryLabels,
  filter: MemoryFilter,
  query: string,
  displayText: (memory: Memory) => string,
): Memory[] {
  const term = query.trim().toLocaleLowerCase();
  return memories.filter((memory) => {
    const label = labels.get(memory.id);
    const matches =
      filter === "all" ||
      (filter === "favorites" && label?.favorite) ||
      (filter === "traces" && memory.trace) ||
      (filter === "songs" && memory.summary?.song) ||
      memory.summary?.experienceKind === filter;
    return (
      matches &&
      (!term ||
        [label?.title, displayText(memory), memory.summary?.song?.title]
          .filter(Boolean)
          .join(" ")
          .toLocaleLowerCase()
          .includes(term))
    );
  });
}
