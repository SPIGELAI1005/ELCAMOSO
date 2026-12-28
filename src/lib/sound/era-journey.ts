import { computeDriveState, IDLE_STATE, type DriveState } from "@/lib/drive/model";
import { withPersonalityTransmission } from "@/lib/drive/drivetrain-resolve";
import { getProfile, type SoundProfile } from "@/lib/sound/profiles";
import { createLoopingNoise } from "@/lib/sound/dsp/noise";

export const ERA_JOURNEY_ID = "time-machine-eras";
export const ERAS = [
  { year: "1700 · Autumn", name: "Romanian Carriage", profileId: "romanian-85-carriage", from: 0 },
  { year: "1978", name: "Trabant", profileId: "traby", from: 15 },
  { year: "1985", name: "American Muscle V8", profileId: "american-muscle-v8", from: 25 },
  { year: "2000", name: "Racing V10", profileId: "racing-v10", from: 35 },
  { year: "2026", name: "Rocket Car", profileId: "rocket-car", from: 45 },
  { year: "2050 · Future", name: "UFO", profileId: "ufo", from: 55 },
] as const;
export const ERA_FADE_SECONDS = 2.4;
const BAND_BUFFER = 2.5;
const DWELL = 1.6;
const CRUISE_SECONDS = 14;
export type EraJourneyStatus = { index: number; incoming: number | null; transitioning: boolean };

export function eraForSpeed(kmh: number): number {
  if (!Number.isFinite(kmh)) return 0;
  return ERAS.reduce((index, era, next) => (kmh >= era.from ? next : index), 0);
}

/** No speed achievement, target or rewards. A smooth chronological story can also advance at a modest steady pace. */
export class EraJourneyDirector {
  private logicalIndex = 0;
  private candidate: number | null = null;
  private since = 0;
  private lastTime = -1;
  private settledSince: number | null = null;
  private cruiseFloor = 0;
  private cruiseAnchor = 0;

  /** A change is at most one adjacent era at a time; while audio is transitioning, keep the target fixed. */
  next(kmh: number, accel: number, time: number, busy = false): number {
    if (!Number.isFinite(kmh) || !Number.isFinite(accel) || !Number.isFinite(time))
      return this.logicalIndex;
    kmh = Math.max(0, kmh);
    if (time <= this.lastTime || time - this.lastTime > 1) {
      this.candidate = null;
      this.settledSince = null;
    }
    this.lastTime = time;
    if (busy) {
      this.candidate = null;
      return this.logicalIndex;
    }
    // Let steady, even low-speed travel play the whole journey without any need to speed up.
    if (kmh < 2 || accel < -0.5 || (this.cruiseFloor > 0 && kmh < this.cruiseAnchor - 5)) {
      this.cruiseFloor = 0;
      this.settledSince = null;
    } else if (kmh >= 6 && Math.abs(accel) < 0.22) {
      this.settledSince ??= time;
      if (time - this.settledSince >= CRUISE_SECONDS) {
        this.cruiseFloor = Math.min(
          ERAS.length - 1,
          Math.max(this.logicalIndex, this.cruiseFloor) + 1,
        );
        this.cruiseAnchor = kmh;
        this.settledSince = time;
      }
    } else {
      this.settledSince = null;
    }
    const up = Math.min(ERAS.length - 1, this.logicalIndex + 1);
    const down = Math.max(0, this.logicalIndex - 1);
    let target = this.logicalIndex;
    if (up > this.logicalIndex && (kmh >= ERAS[up]!.from + BAND_BUFFER || this.cruiseFloor >= up))
      target = up;
    else if (
      down < this.logicalIndex &&
      this.cruiseFloor < this.logicalIndex &&
      kmh < ERAS[this.logicalIndex]!.from - BAND_BUFFER
    )
      target = down;
    if (target === this.logicalIndex) {
      this.candidate = null;
      return target;
    }
    if (this.candidate !== target) {
      this.candidate = target;
      this.since = time;
      return this.logicalIndex;
    }
    if (time - this.since >= DWELL) {
      this.logicalIndex = target;
      this.candidate = null;
    }
    return this.logicalIndex;
  }
  resetTo(index: number) {
    this.logicalIndex = index;
    this.candidate = null;
    this.settledSince = null;
  }
}

export interface EraVoice {
  update(state: DriveState, time: number): void;
  dispose(): void;
  /** Optional for a voice with asynchronous recorded banks. */
  ready?: Promise<unknown>;
}
export type EraVoiceFactory = (
  profile: SoundProfile,
  destination: GainNode,
  index: number,
) => EraVoice;
interface Lane {
  voice: EraVoice;
  gain: GainNode;
  index: number;
  state: DriveState;
  source: SoundProfile;
  ready: boolean;
  requestedAt: number;
}

/** Two-lane mixer of original full source engines. Existing profile IDs and saved settings never change. */
export class EraJourneySynth {
  private director = new EraJourneyDirector();
  private current: Lane;
  private incoming: Lane | null = null;
  private fadeStart = -1;
  private lastTime = -1;
  private status: EraJourneyStatus = { index: 0, incoming: null, transitioning: false };
  private cue: { src: AudioBufferSourceNode; nodes: AudioNode[]; end: number } | null = null;
  private disposed = false;
  private get offline() {
    return "startRendering" in this.ctx;
  }

  constructor(
    private ctx: BaseAudioContext,
    private destination: AudioNode,
    private factory: EraVoiceFactory,
  ) {
    this.current = this.lane(0, 1, ctx.currentTime);
  }
  private lane(index: number, gain: number, t: number): Lane {
    const bus = this.ctx.createGain();
    bus.gain.value = gain;
    bus.gain.setValueAtTime(gain, t);
    bus.connect(this.destination);
    const source = withPersonalityTransmission(getProfile(ERAS[index]!.profileId));
    try {
      const voice = this.factory(source, bus, index);
      const lane: Lane = {
        voice,
        gain: bus,
        index,
        state: IDLE_STATE,
        source,
        requestedAt: t,
        ready: !voice.ready,
      };
      voice.ready?.then(
        () => {
          lane.ready = true;
        },
        () => {
          lane.ready = true;
        },
      );
      return lane;
    } catch (error) {
      bus.disconnect();
      throw error;
    }
  }
  private drop(lane: Lane) {
    const release = () => {
      lane.gain.disconnect();
      lane.voice.dispose();
    };
    if (this.offline && !this.disposed)
      this.ctx.addEventListener("complete", release, { once: true });
    else release();
  }
  private clearCue() {
    if (!this.cue) return;
    const cue = this.cue;
    this.cue = null;
    const release = () => {
      try {
        cue.src.stop();
      } catch {
        /* already stopped */
      }
      for (const n of cue.nodes) n.disconnect();
    };
    if (this.offline && !this.disposed)
      this.ctx.addEventListener("complete", release, { once: true });
    else release();
  }
  private transitionCue(t: number, forward: boolean) {
    this.clearCue();
    // Original soft temporal air sweep, separate from the source voices, no melody or reward.
    const src = createLoopingNoise(this.ctx, "pink", forward ? 0.92 : 1.04);
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 0.57;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.1, t + 0.47);
    gain.gain.linearRampToValueAtTime(0.045, t + 1.4);
    gain.gain.linearRampToValueAtTime(0, t + ERA_FADE_SECONDS);
    bp.frequency.setValueAtTime(forward ? 310 : 850, t);
    bp.frequency.exponentialRampToValueAtTime(forward ? 1120 : 260, t + 1.2);
    bp.frequency.exponentialRampToValueAtTime(300, t + ERA_FADE_SECONDS);
    src.connect(bp).connect(gain).connect(this.destination);
    src.start(t);
    src.stop(t + ERA_FADE_SECONDS + 0.05);
    this.cue = { src, nodes: [src, bp, gain], end: t + ERA_FADE_SECONDS + 0.06 };
  }
  private updateLane(lane: Lane, state: DriveState, t: number, dt: number) {
    const speed = Number.isFinite(state.speed) ? Math.max(0, state.speed) : 0;
    // Outgoing historical voices are not forced to unrealistic speeds during a sudden sensor jump.
    const cap = lane.index < ERAS.length - 1 ? (ERAS[lane.index + 1]!.from + 4) / 3.6 : 100;
    const accel = state.accelerationEstimated ?? state.acceleration;
    lane.state = computeDriveState({
      speed: Math.min(cap, speed),
      acceleration: Number.isFinite(accel) ? Math.max(-4.5, Math.min(4.5, accel)) : 0,
      previous: lane.state,
      profile: lane.source,
      dt,
    });
    lane.voice.update(lane.state, t);
  }
  update(state: DriveState, t: number) {
    if (this.disposed || !Number.isFinite(t)) return;
    const dt = this.lastTime >= 0 ? Math.max(0.004, Math.min(0.09, t - this.lastTime)) : 1 / 60;
    this.lastTime = t;
    if (this.cue && t >= this.cue.end) this.clearCue();
    const target = this.director.next(
      state.speed * 3.6,
      state.accelerationEstimated ?? state.acceleration,
      t,
      this.incoming !== null,
    );
    if (!this.incoming && target !== this.current.index) {
      try {
        this.incoming = this.lane(target, 0, t);
        this.fadeStart = -1;
      } catch {
        this.director.resetTo(this.current.index);
      }
    }
    this.updateLane(this.current, state, t, dt);
    const incoming = this.incoming;
    if (incoming) {
      this.updateLane(incoming, state, t, dt);
      // Give a recorded bank time to decode; a stalled network never silences the outgoing era.
      if (this.fadeStart < 0 && (incoming.ready || t - incoming.requestedAt >= 4)) {
        this.fadeStart = t;
        this.current.gain.gain.setValueAtTime(1, t);
        incoming.gain.gain.setValueAtTime(0, t);
        this.current.gain.gain.linearRampToValueAtTime(0, t + ERA_FADE_SECONDS);
        incoming.gain.gain.linearRampToValueAtTime(1, t + ERA_FADE_SECONDS);
        this.transitionCue(t, incoming.index > this.current.index);
      }
      if (this.fadeStart >= 0 && t >= this.fadeStart + ERA_FADE_SECONDS) {
        this.drop(this.current);
        this.current = incoming;
        this.incoming = null;
        this.fadeStart = -1;
      }
    }
    this.status = {
      index: this.current.index,
      incoming: this.incoming?.index ?? null,
      transitioning: this.fadeStart >= 0,
    };
  }
  snapshot() {
    return this.status;
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.clearCue();
    this.drop(this.current);
    if (this.incoming) this.drop(this.incoming);
    this.incoming = null;
  }
}
