import { describe, expect, it } from "vitest";
import { discoveryProfiles, sanitizeRecentSounds } from "./discovery";

const visible = [
  { id: "gt-v8", category: "Performance" },
  { id: "racing-v10", category: "Performance" },
  { id: "space-ship", category: "Worlds" },
  { id: "snowmobile", category: "Machines" },
  { id: "custom-one", category: "Garage" },
];
const canDrive = (id: string) => id !== "space-ship";
const ids = (
  collection: Parameters<typeof discoveryProfiles>[0],
  favorites: string[] = [],
  recent: string[] = [],
) => discoveryProfiles(collection, visible, favorites, recent, canDrive).map((p) => p.id);

describe("parked discovery", () => {
  it("keeps all catalog results in the existing order", () =>
    expect(ids("all")).toEqual(visible.map((p) => p.id)));
  it("preserves favorites and recent order, excluding unknown and nonvisible profiles", () => {
    expect(
      ids("favorites", ["caravan-carriage", "unknown", "space-ship", "gt-v8", "gt-v8"]),
    ).toEqual(["space-ship", "gt-v8"]);
    expect(ids("recent", [], ["custom-one", "gt-v8", "caravan-carriage", "racing-v10"])).toEqual([
      "custom-one",
      "gt-v8",
      "racing-v10",
    ]);
  });
  it("recommends only presently drive-entitled, visible profiles", () => {
    expect(ids("recommended")).toEqual(["racing-v10", "gt-v8", "snowmobile", "custom-one"]);
    expect(discoveryProfiles("recommended", visible, [], [], () => false)).toEqual([]);
  });
  it("only shows actual visible, recently refined profiles", () =>
    expect(ids("updated")).toEqual(["snowmobile"]));
  it("sanitizes malformed histories and limits storage", () => {
    expect(sanitizeRecentSounds({ id: "gt-v8" })).toEqual([]);
    expect(sanitizeRecentSounds([null, {}, "gt-v8", "gt-v8", "bad/id", "a".repeat(101)])).toEqual([
      "gt-v8",
    ]);
    expect(sanitizeRecentSounds(Array.from({ length: 40 }, (_, i) => "sound-" + i))).toHaveLength(
      12,
    );
  });
});
