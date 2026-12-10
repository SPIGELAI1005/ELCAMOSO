/**
 * Santa Christmas Sleigh: George's own Christmas song as a quiet background overlay.
 *
 * Same mechanism as the Caravan Carriage song overlay (caravan-street-calls.ts): one pre-decoded
 * m4a cut from a song, one buffer source through one gain node into the cabin bus, driven only by
 * speed. Like the Caravan cries it starts once speed has stayed above 15 km/h for 2-4 s (so a brief
 * spike does nothing; Caravan uses 20), pauses below 12 km/h (Caravan 17), and the playing stream is faded, never cut. Here it is a
 * seamless loop (the Caravan clips are one-shots): a 26 s section (8 bars) of the 192 s song, cut
 * where the song repeats and cross-faded at the seam. No filters, no effects, one voice.
 *
 * Source: clip3.mp3 supplied by George (his own song), 78.5 s - 104.4 s.
 */
import type { DriveState } from "@/lib/drive/model";
import type { RecordedCredit } from "@/lib/sound/realism/v2/recorded-loops";
import { fetchPackBytes, primingSeconds, SLEIGH_LEVELS } from "@/lib/sound/sleigh-pack";

export const SLEIGH_SONG_URL = "/sample-packs/recorded/sleigh-v2/song.m4a";
/** Decoded length of the file without AAC priming. */
export const SLEIGH_SONG_SOURCE_SAMPLES = 1254816;
/** Loop window inside the file (0.1 s of silence on each side of the 25.942 s loop). */
export const SLEIGH_SONG_LOOP_START_S = 0.1;
export const SLEIGH_SONG_LOOP_END_S = 0.1 + 25.942;

/** Same gate as the Caravan street calls (arm 2-4 s, hysteresis), with the thresholds lowered from 20/17 to 15/12 km/h so the 20 km/h town speed already has music. */
export const SLEIGH_SONG_TIMING = {
  enterKmh: 15,
  exitKmh: 12,
  armMin: 2,
  armMax: 4,
  /** Fade time constant (s) for fade in / out. */
  tau: 0.6,
} as const;

/** Pure gate (unit-tested): true while the song should be playing. */
export class SongGate {
  private on = false;
  private armStartedAt: number | null = null;
  private armHold = 0;

  constructor(private readonly rand: () => number = Math.random) {}

  step(t: number, kmh: number): boolean {
    const T = SLEIGH_SONG_TIMING;
    const speed = Number.isFinite(kmh) ? Math.max(0, kmh) : 0;
    if (this.on) {
      if (speed < T.exitKmh) {
        this.on = false;
        this.armStartedAt = null;
      }
      return this.on;
    }
    if (speed <= T.enterKmh) {
      this.armStartedAt = null;
      return false;
    }
    if (this.armStartedAt === null) {
      this.armStartedAt = t;
      this.armHold = T.armMin + this.rand() * (T.armMax - T.armMin);
    }
    if (t >= this.armStartedAt + this.armHold) {
      this.on = true;
      this.armStartedAt = null;
    }
    return this.on;
  }
}

export class SleighSong {
  private buffer: AudioBuffer | null = null;
  private offset = 0;
  private src: AudioBufferSourceNode | null = null;
  private stopAt = 0;
  private out: GainNode;
  private disposed = false;
  private wasOn = false;
  starts = 0;
  readonly gate: SongGate;

  constructor(
    private readonly ctx: BaseAudioContext,
    destination: AudioNode,
    rand: () => number = Math.random,
  ) {
    this.gate = new SongGate(rand);
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(destination);
  }

  get ready(): boolean {
    return this.buffer !== null;
  }

  async load(): Promise<void> {
    const bytes = await fetchPackBytes(SLEIGH_SONG_URL, "sleigh-song");
    if (this.disposed) return;
    const buf = await this.ctx.decodeAudioData(bytes.slice(0));
    if (this.disposed) return;
    this.offset = primingSeconds(buf, SLEIGH_SONG_SOURCE_SAMPLES);
    this.buffer = buf;
  }

  update(state: DriveState, t: number) {
    if (this.disposed || !this.buffer) return;
    const kmh = Math.max(0, state.speed || 0) * 3.6;
    const on = this.gate.step(t, kmh);
    if (on === this.wasOn) {
      // retire the faded-out source once its fade is over
      if (!on && this.src && t >= this.stopAt) this.retire();
      return;
    }
    this.wasOn = on;
    const now = Math.max(t, this.ctx.currentTime);
    if (on) {
      if (!this.src) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.buffer;
        src.loop = true;
        src.loopStart = SLEIGH_SONG_LOOP_START_S + this.offset;
        src.loopEnd = SLEIGH_SONG_LOOP_END_S + this.offset;
        src.connect(this.out);
        src.start(now, SLEIGH_SONG_LOOP_START_S + this.offset);
        this.src = src;
        this.starts += 1;
      }
      this.out.gain.setTargetAtTime(SLEIGH_LEVELS.song, now, SLEIGH_SONG_TIMING.tau);
    } else {
      this.out.gain.setTargetAtTime(0, now, SLEIGH_SONG_TIMING.tau);
      this.stopAt = t + SLEIGH_SONG_TIMING.tau * 6;
    }
  }

  private retire() {
    try {
      this.src?.stop();
      this.src?.disconnect();
    } catch {
      /* already stopped */
    }
    this.src = null;
  }

  diagnostics() {
    return {
      connected: !this.disposed,
      ready: this.ready,
      playing: this.wasOn,
      starts: this.starts,
    };
  }

  dispose() {
    this.disposed = true;
    this.retire();
    this.out.disconnect();
  }
}

export const SLEIGH_SONG_CREDIT: RecordedCredit = {
  title: "Santa Christmas Sleigh background song loop",
  author: "George Neacsu (own song)",
  licence: "Own work",
  licenceUrl: "https://www.elcamoso.com/credits",
  sourceUrl: "https://www.elcamoso.com",
  usedIn: "Santa Christmas Sleigh (quiet background music above 15 km/h)",
  attribution: "Song by George Neacsu, used with his permission as the owner.",
};
