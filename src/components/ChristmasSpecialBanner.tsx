import { Link } from "@tanstack/react-router";
import {
  CHRISTMAS_RED,
  CHRISTMAS_RED_DARK,
  CHRISTMAS_SPECIAL_NAME,
  CHRISTMAS_SPECIAL_TERMS_HASH,
  christmasBannerText,
} from "@/lib/billing/christmas-special";
import { useSessionSelector } from "@/lib/store/session-store";
import { isLiveSessionStatus } from "@/lib/ui/chrome";
import { cn } from "@/lib/utils";

/**
 * Twelve CSS-only flakes: fixed positions and timings, no JS loop, no canvas. Each one animates
 * only transform and opacity on its own compositor layer, inside the banner's own box.
 * (left %, size px, fall seconds, negative start delay seconds, sideways drift px)
 */
const FLAKES: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [4, 4, 7.5, -1, 10],
  [12, 3, 9, -5, -8],
  [21, 5, 8, -3, 12],
  [30, 3, 10.5, -7, -10],
  [39, 4, 7, -2, 8],
  [48, 3, 9.5, -6, -12],
  [57, 5, 8.5, -4, 10],
  [66, 3, 10, -8, -8],
  [74, 4, 7.8, -2.5, 12],
  [82, 3, 9.2, -6.5, -10],
  [90, 5, 8.2, -3.5, 8],
  [96, 3, 10.2, -5.5, -6],
];

/**
 * Red and white strip for the Christmas Special (until 25 December, Berlin). Same slots, props and
 * buttons as the Black Friday / Cyber Monday strip, except there is no Sign up button on the
 * banner (George, 10 Dec): a teaser and See terms and conditions only. The Sign up prompt appears
 * when a guest stops a Christmas sound or when the 30 minutes run out. Rendered by
 * DriveSpecialBanner while the special is open.
 * `snow` is false on the Drive screen, and flakes also stop while any audio session is live.
 */
export function ChristmasSpecialBanner({
  className,
  language,
  snow = true,
}: {
  className?: string | undefined;
  language: string | undefined;
  snow?: boolean;
}) {
  const { live } = useSessionSelector((s) => ({ live: isLiveSessionStatus(s.status) }));
  const copy = christmasBannerText(language);
  return (
    <div
      data-testid="christmas-special-banner"
      className={cn(
        "xmas-banner relative flex w-full flex-wrap items-center justify-center gap-x-3 gap-y-1.5 overflow-hidden border-b px-3 py-2 text-xs text-white",
        className,
      )}
      style={{
        borderColor: "#ffffff55",
        background: `linear-gradient(90deg, ${CHRISTMAS_RED_DARK}, ${CHRISTMAS_RED}, ${CHRISTMAS_RED_DARK})`,
      }}
    >
      {snow && !live ? (
        <span className="xmas-snow" aria-hidden="true" data-testid="christmas-snow">
          {FLAKES.map(([left, size, dur, delay, drift], i) => (
            <i
              key={i}
              style={
                {
                  left: `${left}%`,
                  width: size,
                  height: size,
                  animationDuration: `${dur}s`,
                  animationDelay: `${delay}s`,
                  "--xmas-drift": `${drift}px`,
                } as React.CSSProperties
              }
            />
          ))}
        </span>
      ) : null}
      <span className="relative font-semibold tracking-[0.18em] uppercase">
        {CHRISTMAS_SPECIAL_NAME}
      </span>
      <span className="relative text-white/95">{copy.teaser}</span>
      <span className="relative flex flex-wrap items-center justify-center gap-2">
        <Link
          to="/legal/terms"
          hash={CHRISTMAS_SPECIAL_TERMS_HASH}
          className="rounded-sm border border-white/80 px-2.5 py-1 text-[10px] font-semibold tracking-[0.16em] text-white uppercase"
        >
          {copy.terms}
        </Link>
      </span>
    </div>
  );
}
