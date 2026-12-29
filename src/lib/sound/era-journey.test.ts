import { describe, expect, it } from "vitest";
import {
  EraJourneyDirector,
  EraJourneySynth,
  ERAS,
  ERA_JOURNEY_ID,
  eraForSpeed,
  type EraVoice,
} from "./era-journey";
import { IDLE_STATE } from "@/lib/drive/model";
import { getProfile, SOUND_PROFILES } from "./profiles";
import { getStrategy } from "@/lib/sound/realism/strategies";
import { canDriveWithSoundProfile } from "./profile-access";
import { parseSharedSoundParam } from "@/lib/drive/sound-share";
import { resolveVisibleProfileId } from "./admin-only-profiles";
import { loudnessForProfile } from "@/lib/sound/realism/loudness";

function advance(
  director: EraJourneyDirector,
  kmh: number,
  accel: number,
  start: number,
  seconds: number,
) {
  let value = 0;
  for (let t = start; t <= start + seconds + 0.001; t += 0.1) value = director.next(kmh, accel, t);
  return value;
}
function mockContext() {
  const param = () => ({
    value: 0,
    setValueAtTime(v: number) {
      this.value = v;
    },
    linearRampToValueAtTime(v: number) {
      this.value = v;
    },
    exponentialRampToValueAtTime(v: number) {
      this.value = v;
    },
  });
  const node = () => ({
    gain: param(),
    frequency: param(),
    Q: param(),
    playbackRate: param(),
    connect() {
      return this;
    },
    disconnect() {},
    start() {},
    stop() {},
  });
  const ctx = {
    sampleRate: 1000,
    currentTime: 0,
    createGain: node,
    createBiquadFilter: node,
    createBufferSource: node,
    createBuffer(_: number, n: number, rate: number) {
      const data = new Float32Array(n);
      return { duration: n / rate, getChannelData: () => data };
    },
  };
  return { ctx: ctx as unknown as BaseAudioContext, destination: node() as unknown as AudioNode };
}

describe("Journey Through the Eras", () => {
  it("keeps the existing Time Machine identity and shares while preserving the previous voice as Classic", () => {
    expect(ERA_JOURNEY_ID).toBe("time-machine");
    const main = getProfile("time-machine");
    const classic = getProfile("time-machine-classic");
    expect(main.name).toBe("Time Machine");
    expect(main.sourceMode).toBe("hybrid");
    expect(classic.name).toBe("Time Machine Classic");
    expect(classic.voice.harmonics).toEqual([1, 1.5, 2.02, 3.01]);
    expect(getStrategy(classic.id)?.id).toBe(classic.id);
    expect(loudnessForProfile(classic.id)).toBe(1.05);
    expect(loudnessForProfile(main.id)).toBe(1);
    expect(parseSharedSoundParam("time-machine")).toBe(main.id);
    expect(parseSharedSoundParam("time-machine-eras")).toBe(main.id);
    expect(resolveVisibleProfileId("time-machine-eras", false)).toBe(main.id);
    expect(getProfile("time-machine-eras").id).toBe(main.id);
    expect(SOUND_PROFILES.some((p) => p.id === "time-machine-eras")).toBe(false);
    const now = Date.parse("2026-12-29T12:00:00Z");
    expect(canDriveWithSoundProfile(classic, false, undefined, [main.id], now)).toBe(true);
    expect(canDriveWithSoundProfile(classic, false, undefined, [], now)).toBe(false);
  });
  it("maps the six exact original catalog sources in chronological order", () => {
    expect(ERAS.map((x) => x.profileId)).toEqual([
      "romanian-85-carriage",
      "traby",
      "american-muscle-v8",
      "racing-v10",
      "rocket-car",
      "ufo",
    ]);
    expect([0, 15, 25, 35, 45, 55].map(eraForSpeed)).toEqual([0, 1, 2, 3, 4, 5]);
  });
  it("uses hysteresis and dwell, then travels backwards without chatter", () => {
    const d = new EraJourneyDirector();
    expect(advance(d, 14, 0, 0, 2)).toBe(0);
    expect(advance(d, 16.9, 0.3, 2.1, 2)).toBe(0);
    expect(advance(d, 18, 0.3, 4.2, 2)).toBe(1);
    expect(advance(d, 13.3, -0.25, 6.3, 2)).toBe(1);
    expect(advance(d, 10, -0.3, 8.4, 2)).toBe(0);
  });
  it("can hear a future era at ordinary steady speed, and never advances while parked", () => {
    const d = new EraJourneyDirector();
    expect(advance(d, 0, 0, 0, 80)).toBe(0);
    expect(advance(d, 20, 0, 80.1, 90)).toBe(5);
    expect(advance(d, 0, -1, 170.2, 12)).toBe(0);
  });
  it("holds the target during an in-flight transition and ignores invalid motion", () => {
    const d = new EraJourneyDirector();
    expect(advance(d, 60, 1, 0, 2)).toBe(1);
    for (let i = 0; i < 80; i++) expect(d.next(60, 1, 2.1 + i * 0.1, true)).toBe(1);
    expect(d.next(NaN, 1, 10.2)).toBe(1);
    expect(advance(d, 60, 1, 10.3, 2)).toBe(2);
  });
  it("uses at most two source voices, traverses all eras and disposes every source", () => {
    const { ctx, destination } = mockContext();
    let live = 0,
      max = 0;
    const created: string[] = [];
    const disposed: string[] = [];
    const mix = new EraJourneySynth(ctx, destination, (profile): EraVoice => {
      created.push(profile.id);
      live++;
      max = Math.max(max, live);
      return {
        update(state) {
          expect(Number.isFinite(state.rpm)).toBe(true);
        },
        dispose() {
          live--;
          disposed.push(profile.id);
        },
      };
    });
    const visit = new Set<number>();
    for (let i = 0; i < 420; i++) {
      const t = i * 0.2,
        kmh = t < 5 ? 0 : t < 38 ? 60 : t < 44 ? 60 : 0;
      mix.update({ ...IDLE_STATE, speed: kmh / 3.6, acceleration: t < 38 ? 0.3 : -0.7 }, t);
      visit.add(mix.snapshot().index);
    }
    expect([...visit].sort()).toEqual([0, 1, 2, 3, 4, 5]);
    expect(max).toBe(2);
    expect(mix.snapshot().index).toBe(0);
    mix.dispose();
    mix.dispose();
    expect(live).toBe(0);
    expect(disposed.length).toBe(created.length);
  });
});
