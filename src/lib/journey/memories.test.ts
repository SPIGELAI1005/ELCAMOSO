import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  combineMemories,
  filterMemories,
  parseMemoryLabels,
  readMemoryLabels,
  saveMemoryLabel,
  pruneMemoryLabels,
  removeMemoryLabel,
  clearMemoryLabels,
  MEMORY_KEY,
} from "./memories";
import { memoryTrace, memorySummary } from "./memory-fixtures";
import { buildJourneySharePayload } from "./share";

describe("journey memories", () => {
  const old = Date.UTC(2026, 11, 24);
  const recent = Date.UTC(2026, 11, 27);
  let storage: Map<string, string>;
  beforeEach(() => {
    storage = new Map();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
        removeItem: (key: string) => storage.delete(key),
      },
      dispatchEvent: vi.fn(),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("uses the actual original capture date even after a later song summary is saved", () => {
    const rows = combineMemories(
      [memorySummary("both", recent, true)],
      [memoryTrace("both", old), memoryTrace("fresh", recent)],
    );
    expect(rows.map((m) => m.id)).toEqual(["fresh", "both"]);
    expect(rows[1]).toMatchObject({
      date: old,
      summary: { song: { title: "Synthetic Drive Song" } },
    });
    expect(rows[1].trace?.journeyId).toBe("both");
  });
  it("preserves summary-only and incomplete journeys but hides active recordings even with a summary", () => {
    const rows = combineMemories(
      [memorySummary("old", old), memorySummary("active", recent)],
      [memoryTrace("active", recent, "recording"), memoryTrace("recovered", recent, "incomplete")],
    );
    expect(rows.map((m) => m.id)).toEqual(["recovered", "old"]);
  });
  it("supports intersecting search and filters without mutating song metadata", () => {
    const song = memorySummary("both", recent, true);
    const rows = combineMemories([song], [memoryTrace("both", old), memoryTrace("other", recent)]);
    saveMemoryLabel("both", { title: "Private family memory", favorite: true });
    const label = readMemoryLabels();
    const text = () => "GT V8";
    expect(filterMemories(rows, label, "favorites", "family", text).map((m) => m.id)).toEqual([
      "both",
    ]);
    expect(filterMemories(rows, label, "traces", "Synthetic", text).map((m) => m.id)).toEqual([
      "both",
    ]);
    expect(filterMemories(rows, label, "songs", "missing", text)).toEqual([]);
    expect(JSON.stringify(buildJourneySharePayload(song))).not.toContain("Private family memory");
    expect(song.song?.title).toBe("Synthetic Drive Song");
  });
  it("sanitizes labels, preserves favorites on rename, and removes cleared labels", () => {
    expect(saveMemoryLabel("id", { title: "  " + "x".repeat(90), favorite: true })).toBe(true);
    expect(readMemoryLabels().get("id")?.title).toHaveLength(64);
    saveMemoryLabel("id", { title: " " });
    expect(readMemoryLabels().get("id")).toEqual({ title: "", favorite: true });
    saveMemoryLabel("id", { favorite: false });
    expect(storage.has(MEMORY_KEY)).toBe(false);
  });
  it("limits persistence and safely ignores corrupt or unknown fields", () => {
    expect(parseMemoryLabels("invalid").size).toBe(0);
    expect(parseMemoryLabels("x".repeat(65537)).size).toBe(0);
    expect(
      parseMemoryLabels(
        JSON.stringify([["constructor", { title: "Local", favorite: true, token: "secret" }]]),
      ).get("constructor"),
    ).toEqual({ title: "Local", favorite: true });
    for (let i = 0; i < 90; i++) saveMemoryLabel(String(i), { title: String(i) });
    expect(readMemoryLabels().size).toBe(80);
    expect(readMemoryLabels().has("0")).toBe(false);
  });
  it("prunes orphans and supports explicit deletion/reset", () => {
    for (const id of ["summary", "trace", "orphan"]) saveMemoryLabel(id, { favorite: true });
    pruneMemoryLabels(new Set(["summary", "trace"]));
    expect([...readMemoryLabels().keys()]).toEqual(["summary", "trace"]);
    removeMemoryLabel("summary");
    expect(readMemoryLabels().size).toBe(1);
    clearMemoryLabels();
    expect(storage.has(MEMORY_KEY)).toBe(false);
  });
});
