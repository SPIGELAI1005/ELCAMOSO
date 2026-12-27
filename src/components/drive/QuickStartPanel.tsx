import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { CarFront, Smartphone, Headphones, MapPin, AudioLines, Gauge } from "lucide-react";
import { UiIcon } from "@/components/ui/ui-icon";
import { ElcamosoMark } from "@/components/ElcamosoLogo";
import { MODE_DEMO_SRC, stopModeDemo } from "@/components/experiences/ModeDemoButton";
import { GpsHelp } from "./GpsHelp";
import {
  checkParkedGps,
  checkParkedMotion,
  type GpsCheck,
  type MotionCheck,
} from "@/lib/drive/quick-start";
import { quickStartCopy } from "@/lib/drive/quick-start-copy";
import { requestMotionPermission } from "@/lib/motion/phone-sensor-permissions";
import type { Locale } from "@/lib/i18n";

type Mode = "tesla" | "phone" | "audition";
type AudioState = "idle" | "checking" | "playing" | "done" | "error";
const SAMPLE_MS = 8000;
const control =
  "inline-flex min-h-12 items-center justify-center rounded-full border border-border px-5 py-2 text-sm hover:border-foreground focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-40";

/** No Drive session, simulated GPS, journey recording or account calls are started here. */
export function QuickStartPanel({
  locale,
  soundName,
  onClose,
  onStart,
}: {
  locale: Locale;
  soundName: string;
  onClose: () => void;
  onStart: () => void;
}) {
  const c = quickStartCopy(locale);
  const [mode, setMode] = useState<Mode | null>(null);
  const [gps, setGps] = useState<GpsCheck | "idle" | "checking">("idle");
  const [motion, setMotion] = useState<MotionCheck | "idle" | "checking">("idle");
  const [audioState, setAudioState] = useState<AudioState>("idle");
  const [heard, setHeard] = useState(false);
  const [parked, setParked] = useState(false);
  const generation = useRef(0);
  const audio = useRef<HTMLAudioElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const isPlaying = audioState === "playing" || audioState === "checking";

  function disposeSample() {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    const old = audio.current;
    audio.current = null;
    if (old) {
      old.pause();
      old.removeAttribute("src");
      old.load();
    }
  }
  function finishSample(state: AudioState) {
    disposeSample();
    setAudioState(state);
  }
  useEffect(() => {
    stopModeDemo();
    heading.current?.focus();
    function hidden() {
      if (document.visibilityState === "hidden") finishSample("idle");
    }
    document.addEventListener("visibilitychange", hidden);
    return () => {
      ++generation.current;
      disposeSample();
      document.removeEventListener("visibilitychange", hidden);
    };
  }, []);

  function playSample() {
    disposeSample();
    setHeard(false);
    setAudioState("checking");
    const src = MODE_DEMO_SRC.engine;
    if (!src) {
      setAudioState("error");
      return;
    }
    const player = new Audio(src);
    player.setAttribute("playsinline", "");
    player.preload = "none";
    player.volume = 0.25;
    audio.current = player;
    const fail = () => {
      if (audio.current === player) finishSample("error");
    };
    player.addEventListener("error", fail, { once: true });
    player.addEventListener(
      "ended",
      () => {
        if (audio.current === player) finishSample("done");
      },
      { once: true },
    );
    player.addEventListener(
      "playing",
      () => {
        if (audio.current !== player) return;
        if (timer.current !== null) clearTimeout(timer.current);
        setAudioState("playing");
        timer.current = setTimeout(() => finishSample("done"), SAMPLE_MS);
      },
      { once: true },
    );
    timer.current = setTimeout(fail, 12_000);
    void player.play().catch(fail);
  }
  function choose(next: Mode | null) {
    ++generation.current;
    finishSample("idle");
    setHeard(false);
    setGps("idle");
    setMotion("idle");
    setParked(false);
    setMode(next);
    if (next === "audition") playSample();
  }
  async function gpsCheck() {
    const current = generation.current;
    setGps("checking");
    const result = await checkParkedGps(navigator.geolocation);
    if (current === generation.current) setGps(result);
  }
  async function motionCheck() {
    const current = generation.current;
    setMotion("checking");
    const result = await checkParkedMotion(requestMotionPermission, window);
    if (current === generation.current) setMotion(result);
  }
  function start() {
    if (!parked || !mode || mode === "audition" || gps === "checking" || motion === "checking")
      return;
    ++generation.current;
    disposeSample();
    onStart();
  }

  return (
    <section
      data-testid="quick-start"
      aria-labelledby="quick-start-title"
      className="relative z-10 mx-auto w-full max-w-2xl flex-1 px-1 pb-24 pt-5 sm:px-5 sm:pt-8"
    >
      <header className="mb-6 text-center">
        <ElcamosoMark className="mx-auto mb-4 h-9 w-auto" />
        <h2
          id="quick-start-title"
          tabIndex={-1}
          ref={heading}
          className="text-3xl font-light tracking-tight outline-none"
        >
          {c.title}
        </h2>
        <p className="mt-3 text-sm text-muted-foreground">{c.intro}</p>
      </header>
      {!mode ? (
        <div className="grid gap-3">
          {(
            [
              ["tesla", CarFront, c.tesla, c.teslaHint],
              ["phone", Smartphone, c.phone, c.phoneHint],
              ["audition", Headphones, c.audition, c.auditionHint],
            ] as const
          ).map(([id, Icon, title, hint]) => (
            <button
              type="button"
              key={id}
              onClick={() => choose(id)}
              className="flex min-h-24 items-center gap-4 rounded-xl border border-border bg-background/90 p-4 text-left hover:border-foreground/65 focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <UiIcon icon={Icon} className="size-6 shrink-0 text-foreground" />
              <span>
                <span className="block text-base font-medium">{title}</span>
                <span className="mt-1 block text-sm text-muted-foreground">{hint}</span>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-xl font-light">
              {mode === "tesla" ? c.tesla : mode === "phone" ? c.phone : c.audition}
            </h3>
            <button type="button" onClick={() => choose(null)} className={control}>
              {c.change}
            </button>
          </div>
          {mode !== "audition" && (
            <p className="text-sm leading-relaxed text-muted-foreground">
              {mode === "tesla" ? c.teslaConnect : c.phoneConnect}
            </p>
          )}
          <div className="rounded-xl border border-border p-4 space-y-3">
            <h4 className="flex items-center gap-2 font-medium">
              <UiIcon icon={AudioLines} />
              {c.sample}
            </h4>
            <p className="text-sm leading-relaxed text-muted-foreground">{c.sampleHint}</p>
            <button
              type="button"
              className={control}
              onClick={() => (isPlaying ? finishSample("done") : playSample())}
            >
              {isPlaying ? c.stop : c.play}
            </button>
            {audioState !== "idle" && (
              <p
                data-testid="quick-start-audio-status"
                role="status"
                className="text-sm text-muted-foreground"
              >
                {audioState === "checking"
                  ? c.audioChecking
                  : audioState === "playing"
                    ? c.audioPlaying
                    : audioState === "done"
                      ? c.audioDone
                      : c.audioError}
              </p>
            )}
            {mode !== "audition" &&
              (audioState === "playing" || audioState === "done" || heard) && (
                <label className="flex min-h-11 items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={heard}
                    onChange={(e) => setHeard(e.target.checked)}
                    className="size-5 shrink-0 accent-white"
                  />
                  {c.audioConfirm}
                </label>
              )}
          </div>
          {mode === "audition" ? (
            <Link to="/sounds" className={control}>
              {c.browse}
            </Link>
          ) : (
            <>
              <div className="rounded-xl border border-border p-4 space-y-3">
                <h4 className="flex items-center gap-2 font-medium">
                  <UiIcon icon={MapPin} />
                  {c.gps}
                </h4>
                <p
                  data-testid="quick-start-gps-status"
                  role="status"
                  className="text-sm text-muted-foreground"
                >
                  {c.gpsResults[gps]}
                </p>
                <button
                  type="button"
                  className={control}
                  onClick={() => void gpsCheck()}
                  disabled={gps === "checking"}
                >
                  {c.checkGps}
                </button>
                <GpsHelp locale={locale} />
              </div>
              <div className="rounded-xl border border-border p-4 space-y-3">
                <h4 className="flex items-center gap-2 font-medium">
                  <UiIcon icon={Gauge} />
                  {c.motion}
                </h4>
                <p
                  data-testid="quick-start-motion-status"
                  role="status"
                  className="text-sm text-muted-foreground"
                >
                  {c.motionResults[motion]}
                </p>
                <button
                  type="button"
                  className={control}
                  onClick={() => void motionCheck()}
                  disabled={motion === "checking"}
                >
                  {c.checkMotion}
                </button>
                <p className="text-xs text-muted-foreground">{c.optional}</p>
              </div>
              <div className="space-y-3 rounded-xl border border-border p-4">
                <p className="text-sm">
                  {c.current}: <strong className="font-medium">{soundName}</strong>
                </p>
                {gps !== "ready" && (
                  <p className="text-xs leading-relaxed text-muted-foreground">{c.noFixHint}</p>
                )}
                <label className="flex min-h-12 items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={parked}
                    onChange={(e) => setParked(e.target.checked)}
                    className="size-5 shrink-0 accent-white"
                  />
                  {c.parked}
                </label>
                <button
                  type="button"
                  onClick={start}
                  disabled={!parked || gps === "checking" || motion === "checking"}
                  className="min-h-14 w-full rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground disabled:opacity-40"
                >
                  {gps === "ready" ? c.start : c.startWithoutFix}
                </button>
              </div>
            </>
          )}
        </div>
      )}
      <p className="mt-5 text-center text-xs text-muted-foreground">{c.privacy}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={() => {
            ++generation.current;
            disposeSample();
            onClose();
          }}
          className={control}
        >
          {c.back}
        </button>
        <Link to="/instructions" className={control}>
          {c.fullGuide}
        </Link>
      </div>
    </section>
  );
}
