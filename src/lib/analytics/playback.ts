import type { AnalyticsEventType } from "./events";
export type PlaybackKind = "drive" | "audition";
export interface PlaybackSample {
  profileId: string;
  kind: PlaybackKind;
  clockMs: number;
}
type Emit = (type: AnalyticsEventType, props: Record<string, string | number | boolean>) => void;
const CHECKPOINT_MS = 60_000;
const MAX_SAMPLE_GAP_MS = 5_000;
/** Audio-clock deltas, bounded by the monotonic wall clock: no extrapolating
 * during browser suspension, process sleep, mute or hidden documents. */
export class PlaybackObserver {
  private segment: {
    profileId: string;
    kind: PlaybackKind;
    clockMs: number;
    wall: number;
    total: number;
    unsent: number;
    started: boolean;
    uncertain: boolean;
  } | null = null;
  constructor(private emit: Emit) {}
  private props(s: { profileId: string; kind: PlaybackKind }) {
    return { profileId: s.profileId, kind: s.kind };
  }
  discard() {
    this.segment = null;
  }
  finish() {
    const s = this.segment;
    this.segment = null;
    if (!s?.started) return;
    if (s.unsent > 0) this.emit("playback_time", { ...this.props(s), ms: Math.round(s.unsent) });
    this.emit("playback_end", {
      ...this.props(s),
      ms: Math.round(s.total),
      complete: !s.uncertain,
    });
  }
  observe(sample: PlaybackSample | null, wall: number) {
    if (!sample || !Number.isFinite(sample.clockMs) || !Number.isFinite(wall)) {
      this.finish();
      return;
    }
    const s = this.segment;
    if (
      !s ||
      s.profileId !== sample.profileId ||
      s.kind !== sample.kind ||
      sample.clockMs < s.clockMs
    ) {
      this.finish();
      this.segment = { ...sample, wall, total: 0, unsent: 0, started: false, uncertain: false };
      return;
    }
    const realDelta = wall - s.wall;
    const audioDelta = sample.clockMs - s.clockMs;
    s.wall = wall;
    s.clockMs = sample.clockMs;
    if (realDelta < 0 || realDelta > MAX_SAMPLE_GAP_MS || audioDelta > MAX_SAMPLE_GAP_MS) {
      s.uncertain = true;
      return;
    }
    const delta = Math.min(realDelta, audioDelta);
    if (delta <= 0) return;
    if (!s.started) {
      s.started = true;
      this.emit("playback_start", this.props(s));
    }
    s.total += delta;
    s.unsent += delta;
    if (s.unsent >= CHECKPOINT_MS) {
      this.emit("playback_time", { ...this.props(s), ms: Math.round(s.unsent) });
      s.unsent = 0;
    }
  }
}
