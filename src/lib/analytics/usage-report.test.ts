import { describe, expect, it, vi } from "vitest";
import { dayOf, emptyDay } from "./events";
import { readUsageReport, usageRange, type UsageReadStore } from "./usage-report";

const NOW = Date.parse("2026-12-27T12:00:00Z");
const batch = (day: string, deviceId: string, km = 10) => ({
  deviceId,
  device: "tesla",
  events: [{ t: "drive_end", at: Date.parse(day + "T11:00:00Z"), p: { km, durationMs: 600000 } }],
});
function fixture(entries: [string, unknown][]) {
  const values = new Map(entries);
  const list = vi.fn(async (prefix: string, limit: number, cursor?: string) => {
    const keys = [...values.keys()].filter((k) => k.startsWith(prefix)).sort();
    const start = Number(cursor ?? 0);
    const blobs = keys.slice(start, start + limit).map((pathname) => ({ pathname, url: pathname }));
    const end = start + blobs.length;
    return { blobs, hasMore: end < keys.length, cursor: String(end) };
  });
  const read = vi.fn(async (key: string) => values.get(key));
  const put = vi.fn(() => {
    throw Error("GET must never put");
  });
  const del = vi.fn(() => {
    throw Error("GET must never delete");
  });
  return { values, list, read, put, del };
}
describe("admin usage report", () => {
  it("uses UTC calendar boundaries, deduplicates devices, fills missing calendar days", async () => {
    const store = fixture([
      ["analytics/raw/2026-12-20/a.json", batch("2026-12-20", "device-20")],
      ["analytics/raw/2026-12-26/b.json", batch("2026-12-26", "device-26")],
    ]);
    const result = await readUsageReport(store, 30, NOW);
    expect(result.status).toBe("complete");
    if (result.status === "unavailable") throw Error("missing");
    expect(result.dau).toBe(0);
    expect(result.wau).toBe(1);
    expect(result.days).toHaveLength(30);
    expect(result.days.at(-1)).toEqual({ day: "2026-12-27", activeDevices: 0 });
    expect(result.total.drives).toBe(2);
    expect(JSON.stringify(result)).not.toContain("device-26");
    expect(store.put).not.toHaveBeenCalled();
    expect(store.del).not.toHaveBeenCalled();
  });
  it("merges late arrival by event day with legacy summary, repeat reads unchanged", async () => {
    const day = "2026-12-26";
    const store = fixture([
      [
        "analytics/daily/" + day + ".json",
        { ...emptyDay(day), drives: 7, km: 70, devices: { "device-01": "phone" } },
      ],
      ["analytics/raw/2026-12-27/late.json", batch(day, "device-02")],
    ]);
    const result = await readUsageReport(store, 30, NOW);
    if (result.status === "unavailable") throw Error("missing");
    expect(result.status).toBe("partial");
    expect(result.issues).toContain("legacy-daily");
    expect(result.total.drives).toBe(8);
    expect(result.total.km).toBe(80);
    expect(result.days.find((d) => d.day === day)?.activeDevices).toBe(2);
    expect(await readUsageReport(store, 30, NOW)).toEqual(result);
    expect(store.values.size).toBe(2);
    expect(store.put).not.toHaveBeenCalled();
    expect(store.del).not.toHaveBeenCalled();
  });
  it("does not re-add unreconciled same-receipt raw files to old compacted totals", async () => {
    const day = "2026-12-26";
    const store = fixture([
      ["analytics/daily/" + day + ".json", { ...emptyDay(day), drives: 7 }],
      ["analytics/raw/" + day + "/possible-duplicate.json", batch(day, "device-02")],
    ]);
    const result = await readUsageReport(store, 30, NOW);
    if (result.status === "unavailable") throw Error("missing");
    expect(result.issues).toContain("legacy-overlap");
    expect(result.total.drives).toBe(7);
    expect(store.values.size).toBe(2);
  });
  it("reports unavailable rather than synthetic zero when listings or all relevant reads fail", async () => {
    const broken: UsageReadStore = {
      list: async () => {
        throw Error("missing");
      },
      read: async () => null,
    };
    expect(await readUsageReport(broken, 30, NOW)).toMatchObject({
      status: "unavailable",
      issues: ["list-failed"],
    });
    const store = fixture([["analytics/raw/2026-12-27/a.json", null]]);
    expect(await readUsageReport(store, 7, NOW)).toMatchObject({
      status: "unavailable",
      issues: ["read-failed"],
    });
  });
  it("reports partial when a read fails; good data survives", async () => {
    const store = fixture([
      ["analytics/raw/2026-12-27/a.json", null],
      ["analytics/raw/2026-12-27/b.json", batch(dayOf(NOW), "device-01")],
    ]);
    const result = await readUsageReport(store, 7, NOW);
    if (result.status === "unavailable") throw Error("missing");
    expect(result.status).toBe("partial");
    expect(result.issues).toContain("read-failed");
    expect(result.total.drives).toBe(1);
  });
  it("avoids outside-month history and labels capped scans partial", async () => {
    const store = fixture(
      Array.from({ length: 2001 }, (_, i) => [`analytics/raw/2026-12-01/${i}.json`, {}]),
    );
    const result = await readUsageReport(store, 7, NOW);
    expect(result.status).toBe("partial");
    expect(result.issues).toContain("scan-limit");
    expect(store.read).not.toHaveBeenCalled();
  });
  it("does not spend the scan budget on unrelated months", async () => {
    const store = fixture([
      ...Array.from({ length: 2001 }, (_, i): [string, unknown] => [
        `analytics/raw/2026-01-01/${i}.json`,
        {},
      ]),
      ["analytics/raw/2026-12-27/current.json", batch("2026-12-27", "device-01")],
    ]);
    const result = await readUsageReport(store, 7, NOW);
    expect(result.status).toBe("complete");
    if (result.status === "unavailable") throw Error("missing");
    expect(result.total.drives).toBe(1);
    expect(store.read).toHaveBeenCalledTimes(1);
  });
  it("includes new immutable batches even when an old daily summary exists", async () => {
    const today = dayOf(NOW);
    const legacy = { ...emptyDay(today), drives: 7 };
    const store = fixture([
      ["analytics/daily/" + today + ".json", legacy],
      ["analytics/raw/" + today + "/legacy.json", batch(today, "device-old")],
      [
        "analytics/raw/" + today + "/v2-1798372800000-32c4d2ec-a7d1-4f07-9212-abae615b5924.json",
        batch(today, "device-new"),
      ],
    ]);
    const result = await readUsageReport(store, 7, NOW);
    if (result.status === "unavailable") throw Error("missing");
    expect(result.total.drives).toBe(8);
    expect(result.issues).toContain("legacy-overlap");
  });
  it("preserves historical cockpit counts separately from observed rendering", async () => {
    const day = dayOf(NOW);
    const store = fixture([
      [
        "analytics/daily/" + day + ".json",
        { ...emptyDay(day), plays: { "racing-v10": 9 }, listenMs: { "racing-v10": 90000 } },
      ],
      [
        "analytics/raw/" + day + "/v2-1798372800000-32c4d2ec-a7d1-4f07-9212-abae615b5924.json",
        {
          deviceId: "device-new",
          device: "tesla",
          events: [
            { t: "playback_start", at: NOW, p: { profileId: "racing-v10", kind: "drive" } },
            {
              t: "playback_time",
              at: NOW,
              p: { profileId: "racing-v10", kind: "drive", ms: 5000 },
            },
            {
              t: "playback_end",
              at: NOW,
              p: { profileId: "racing-v10", kind: "drive", ms: 5000, complete: true },
            },
            {
              t: "playback_start",
              at: NOW,
              p: { profileId: "gt-v8", kind: "audition", test: true },
            },
          ],
        },
      ],
    ]);
    const result = await readUsageReport(store, 7, NOW);
    if (result.status === "unavailable") throw Error("missing");
    expect(result.total.plays["racing-v10"]).toBe(9);
    expect(result.total.drivePlaybackStarts["racing-v10"]).toBe(1);
    expect(result.total.drivePlaybackMs["racing-v10"]).toBe(5000);
    expect(result.total.driveShortSegments["racing-v10"]).toBe(1);
    expect(result.total.auditionPlaybackStarts).toEqual({});
    expect(result.total.test).toBe(1);
  });
  it("retains historical raw events older than ingestion's 45-day submission window", async () => {
    const store = fixture([
      ["analytics/raw/2026-10-30/older.json", batch("2026-10-30", "device-01")],
    ]);
    const result = await readUsageReport(store, 90, NOW);
    if (result.status === "unavailable") throw Error("missing");
    expect(result.total.drives).toBe(1);
  });
  it("bounds and validates range and does not count impossible event dates", async () => {
    expect(usageRange("nonsense")).toBe(30);
    expect(usageRange(0)).toBe(7);
    expect(usageRange(999)).toBe(90);
    const store = fixture([
      ["analytics/raw/2026-12-27/a.json", batch("2026-12-27", "device-01", -10)],
    ]);
    const result = await readUsageReport(store, 7, NOW);
    expect(result.status).toBe("partial");
  });
});
