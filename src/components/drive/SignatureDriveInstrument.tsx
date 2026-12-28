import { memo, useEffect, useId, useState } from "react";
import {
  isNewYearSignatureEdition,
  signatureCopy,
  signatureDriveId,
  type SignatureDriveId,
} from "@/lib/drive/signature-display";
import type { Locale } from "@/lib/i18n";

function polar(r: number, degrees: number) {
  const a = (degrees * Math.PI) / 180;
  return { x: (180 + r * Math.cos(a)).toFixed(3), y: (180 + r * Math.sin(a)).toFixed(3) };
}

/** Original, low-distraction dials. No racing zone, countdown or animation loop. */
export const SignatureDriveInstrument = memo(function SignatureDriveInstrument({
  profileId,
  response,
}: {
  profileId: SignatureDriveId;
  response: number;
}) {
  const gradient = useId();
  const time = profileId === "time-machine";
  const amount = Number.isFinite(response) ? Math.max(0, Math.min(1, response)) : 0;
  return (
    <svg
      viewBox="0 0 360 360"
      aria-hidden="true"
      data-testid="signature-drive-instrument"
      data-signature-theme={time ? "chronograph" : "quiet-horizon"}
      className="pointer-events-none absolute inset-[-12%] h-[124%] w-[124%] overflow-hidden"
      fill="none"
    >
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={time ? "#f4d49b" : "#c6e5d4"} />
          <stop offset="55%" stopColor={time ? "#a08153" : "#87b8a8"} />
          <stop offset="100%" stopColor={time ? "#8bdadf" : "#648f88"} />
        </linearGradient>
      </defs>
      <circle cx="180" cy="180" r="158" fill="#071214" fillOpacity={time ? 0.84 : 0.72} />
      {time ? (
        <g>
          <circle
            cx="180"
            cy="180"
            r="156"
            stroke={`url(#${gradient})`}
            strokeWidth="1.7"
            strokeOpacity="0.84"
          />
          <circle cx="180" cy="180" r="151" stroke="#ebc98a" strokeOpacity="0.24" />
          {Array.from({ length: 60 }, (_, i) => {
            const major = i % 5 === 0;
            const cardinal = i % 15 === 0;
            const from = polar(major ? 134 : 142, i * 6 - 90);
            const to = polar(148, i * 6 - 90);
            return (
              <line
                key={i}
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke={cardinal ? "#a2e2e4" : "#efd39f"}
                strokeWidth={major ? 1.8 : 0.75}
                strokeOpacity={major ? 0.82 : 0.36}
              />
            );
          })}
          <circle cx="180" cy="180" r="124" stroke="#e9c794" strokeOpacity="0.18" />
          <path
            d="M 61 158 A 121 121 0 0 1 152 62"
            stroke="#85d5d9"
            strokeWidth="3"
            strokeLinecap="round"
            strokeOpacity={0.45 + amount * 0.25}
          />
          <path
            d="M 299 202 A 121 121 0 0 1 208 298"
            stroke="#e6c286"
            strokeWidth="3"
            strokeLinecap="round"
            strokeOpacity={0.45 + amount * 0.22}
          />
          <path
            d="M 180 47 L 184 53 L 180 59 L 176 53 Z M 180 301 L 184 307 L 180 313 L 176 307 Z"
            fill="#eacb97"
          />
        </g>
      ) : (
        <g>
          <circle cx="180" cy="180" r="151" stroke="#bedfcf" strokeOpacity="0.38" strokeWidth="1" />
          <path
            d="M 53 187 C 27 99 108 37 184 38 C 267 37 328 108 316 186 C 307 272 236 322 155 313 C 88 306 46 258 53 187 Z"
            stroke={`url(#${gradient})`}
            strokeWidth="2.3"
            strokeOpacity="0.75"
          />
          <path
            d="M 62 179 C 50 114 119 58 185 60 C 256 62 309 120 301 184 C 291 249 244 299 176 298 C 111 297 64 244 62 179 Z"
            stroke="#a9d8c3"
            strokeOpacity={0.29 + amount * 0.09}
            strokeWidth="1.3"
          />
          <path
            d="M 71 231 C 96 288 160 304 220 288 C 258 276 280 250 290 222"
            stroke="#8dbbb0"
            strokeWidth="3"
            strokeOpacity="0.45"
            strokeLinecap="round"
          />
          <path
            d="M 83 126 C 106 88 148 76 176 77 C 218 75 250 93 276 123"
            stroke="#c2dfd0"
            strokeWidth="1.6"
            strokeOpacity="0.4"
            strokeLinecap="round"
          />
        </g>
      )}
    </svg>
  );
});

/** Parked and active surfaces share a compact identity; no timer while driving. */
export function SignatureDriveSubtitle({
  profileId,
  locale,
}: {
  profileId: string;
  locale: Locale;
}) {
  const id = signatureDriveId(profileId);
  const [edition, setEdition] = useState(false);
  useEffect(() => {
    if (!id) return;
    const refresh = () => setEdition(isNewYearSignatureEdition(Date.now()));
    refresh();
    // Refresh only the calendar label, never a countdown or animated dial.
    const timer = window.setInterval(refresh, 60_000);
    return () => window.clearInterval(timer);
  }, [id]);
  if (!id) return null;
  const copy = signatureCopy(id, locale);
  return (
    <p
      data-testid="signature-drive-subtitle"
      className="mt-1 truncate text-[11px] font-medium tracking-[0.12em]"
      style={{ color: id === "time-machine" ? "#f1d29a" : "#b6dcca" }}
    >
      {profileId === "time-machine-eras"
        ? {
            en: "Journey Through the Eras",
            de: "Reise durch die Epochen",
            ro: "Călătorie prin epoci",
          }[locale]
        : edition
          ? copy.edition
          : copy.subtitle}
    </p>
  );
}
