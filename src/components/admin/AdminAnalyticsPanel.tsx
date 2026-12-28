import { useCallback, useEffect, useRef, useState } from "react";

import type { UsageReport } from "@/lib/analytics/usage-report";
import { FEEDBACK_CATEGORY_LABEL } from "@/lib/feedback/feedback-core";

type Money =
  | { connected: false }
  | { connected: true; error: string }
  | {
      connected: true;
      mode: string;
      activeSubscriptions: number;
      lifetimePurchases: number;
      revenue30d: number | null;
      revenueAll: number | null;
      currency: string | null;
      partial?: boolean;
    };
type Broadcast = { id: string; at: string; title: string; body: string };
type Payload = {
  usage: UsageReport;
  money: Money;
  broadcast: Broadcast[];
  feedbackByCategory: Record<string, number> | null;
};

const card = "rounded-xl border border-white/10 bg-white/[0.03] p-4";

function Bars({
  data,
  unit = "",
}: {
  data: { label: string; value: number }[] | null;
  unit?: string;
}) {
  if (!data) return <p className="text-xs opacity-60">Unavailable</p>;
  const max = Math.max(1, ...data.map((d) => d.value));
  if (!data.length) return <p className="text-xs opacity-50">No data yet.</p>;
  return (
    <ul className="space-y-1.5">
      {data.map((d) => (
        <li key={d.label} className="grid grid-cols-[8rem_1fr_4rem] items-center gap-2 text-xs">
          <span className="truncate opacity-80">{d.label}</span>
          <span className="h-2 rounded-full bg-white/5">
            <span
              className="block h-2 rounded-full bg-gradient-to-r from-amber-500 to-red-500"
              style={{ width: `${(d.value / max) * 100}%` }}
            />
          </span>
          <span className="text-right tabular-nums opacity-80">
            {d.value.toLocaleString()}
            {unit}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Spark({ values, labels }: { values: number[]; labels: string[] }) {
  const w = 600;
  const h = 110;
  const max = Math.max(1, ...values);
  const bw = w / Math.max(1, values.length);
  return (
    <svg
      viewBox={`0 0 ${w} ${h + 16}`}
      className="w-full"
      role="img"
      aria-label="Daily active devices"
    >
      {values.map((v, i) => {
        const bh = (v / max) * h;
        return (
          <rect
            key={i}
            x={i * bw + 2}
            y={h - bh}
            width={Math.max(1, bw - 4)}
            height={bh}
            rx={2}
            fill="#f59e0b"
            opacity={0.85}
          >
            <title>{`${labels[i]}: ${v}`}</title>
          </rect>
        );
      })}
      <line x1={0} x2={w} y1={h} y2={h} stroke="rgba(255,255,255,.15)" />
      <text x={0} y={h + 13} fill="rgba(255,255,255,.5)" fontSize={10}>
        {labels[0] ?? ""}
      </text>
      <text x={w} y={h + 13} fill="rgba(255,255,255,.5)" fontSize={10} textAnchor="end">
        {labels[labels.length - 1] ?? ""}
      </text>
      <text x={w} y={10} fill="rgba(255,255,255,.5)" fontSize={10} textAnchor="end">
        max {max}
      </text>
    </svg>
  );
}

function Kpi({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string | undefined;
}) {
  return (
    <div className={card}>
      <div className="text-[11px] uppercase tracking-wider opacity-60">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      {hint && <div className="mt-0.5 text-[11px] opacity-50">{hint}</div>}
    </div>
  );
}

function H({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="mb-3 mt-8 text-sm font-semibold uppercase tracking-wider text-amber-400">
      {children}
    </h3>
  );
}

const top = (o: Record<string, number>, n = 8, decimals = 0) =>
  Object.entries(o)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([label, value]) => ({
      label,
      value: Math.round(value * 10 ** decimals) / 10 ** decimals,
    }));

export function AdminAnalyticsPanel() {
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState(30);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setError(null);
    setLoading(true);
    setData(null);
    try {
      const r = await fetch(`/api/admin/analytics?days=${range}`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      const b = (await r.json()) as Payload & { error?: string };
      if (!r.ok) throw new Error(b.error ?? "Failed");
      if (requestId.current === id) setData(b);
    } catch (e) {
      if (requestId.current === id) setError(e instanceof Error ? e.message : "Failed");
    } finally {
      if (requestId.current === id) setLoading(false);
    }
  }, [range]);
  useEffect(() => void load(), [load]);

  async function post(payload: object) {
    setBusy(true);
    try {
      const r = await fetch("/api/admin/analytics", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const b = (await r.json()) as { error?: string };
      if (!r.ok) throw new Error(b.error ?? "Failed");
      setTitle("");
      setBody("");
      await load();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  const usage = data?.usage;
  const s = usage && usage.status !== "unavailable" ? usage : null;
  const t = s?.total;
  const kinds = s?.types ?? {};
  const avgKm = t?.drives ? (t.km / t.drives).toFixed(1) : "–";
  const avgMin = t?.drives ? Math.round(t.driveMs / t.drives / 60000) : 0;
  const reported = (value: string | number | undefined) =>
    s && value !== undefined ? (s.status === "partial" ? "~" + value : value) : "–";
  const money = data?.money;

  return (
    <section className="mt-10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Analytics</h2>
        <div className="flex gap-1 text-xs">
          {[7, 30, 90].map((d) => (
            <button
              key={d}
              onClick={() => setRange(d)}
              className={`rounded-full border px-3 py-1 ${range === d ? "border-amber-400 text-amber-300" : "border-white/15 opacity-70"}`}
            >
              {d} days
            </button>
          ))}
        </div>
      </div>
      <p className="mt-1 text-xs opacity-60">
        Reported activity from devices that enabled Usage Insights, not all drivers. Uploads may be
        delayed; no GPS routes are collected. Date range is UTC.
      </p>
      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
      <div role="status" className="mt-3 text-sm">
        {loading
          ? "Loading source data…"
          : !usage || usage.status === "unavailable"
            ? "Usage data unavailable — not zero activity."
            : usage.status === "partial"
              ? "Partial / unreconciled usage data. Estimates may be incomplete or inaccurate."
              : "Source scan complete. Reported events are not independently verified."}
        {usage ? (
          <span className="mt-1 block text-xs opacity-70">
            Read at {new Date(usage.asOf).toLocaleString()} · Vercel Blob · {usage.range} UTC days
          </span>
        ) : null}
      </div>
      {s?.receiptCoverage && (
        <p className="mt-1 text-xs opacity-70">
          Receipt-date listings complete: {s.receiptCoverage.complete}/{s.receiptCoverage.requested}
          {s.receiptCoverage.partial || s.receiptCoverage.unscanned
            ? ` · ${s.receiptCoverage.partial} partial, ${s.receiptCoverage.unscanned} unscanned. Charts show observed events; missing activity is not a verified zero.`
            : " · Complete listings do not establish opt-in population coverage."}
        </p>
      )}
      {usage?.status === "partial" ? (
        <ul className="mt-2 text-xs text-amber-300">
          {usage.issues.map((issue) => (
            <li key={issue}>
              {
                {
                  "scan-limit": "Storage scan capped; additional records may exist.",
                  "list-failed": "Some storage listings failed.",
                  "read-failed": "Some stored records could not be read.",
                  "invalid-record": "Some records were invalid and excluded.",
                  "legacy-daily": "Historical daily summaries have not been reconciled.",
                  "legacy-overlap":
                    "Raw files potentially already in historical summaries were excluded until reconciliation.",
                }[issue]
              }
            </li>
          ))}
        </ul>
      ) : null}
      <button
        type="button"
        className="mt-2 min-h-11 text-xs underline"
        onClick={() => void load()}
        disabled={loading}
      >
        Refresh reporting
      </button>

      <H>Usage</H>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="DAU" value={reported(s?.dau)} hint="devices today (UTC)" />
        <Kpi label="WAU" value={reported(s?.wau)} hint="last 7 calendar days (UTC)" />
        <Kpi label="Reported drive endings" value={reported(t?.drives)} hint={`${range} days`} />
        <Kpi
          label="Kilometres"
          value={reported(t ? Math.round(t.km).toLocaleString() : undefined)}
          hint={t ? `avg ${avgKm} km · ${avgMin} min` : undefined}
        />
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-[2fr_1fr]">
        <div className={card}>
          <div className="mb-2 text-xs opacity-60">Active devices per day</div>
          {s ? (
            <Spark
              values={s.days.map((d) => d.activeDevices)}
              labels={s.days.map((d) => d.day.slice(5))}
            />
          ) : (
            <p className="text-xs opacity-60">Unavailable</p>
          )}
        </div>
        <div className={card}>
          <div className="mb-2 text-xs opacity-60">Devices by type</div>
          <Bars
            data={
              s
                ? ["tesla", "phone", "tablet", "desktop", "unknown"]
                    .filter((k) => kinds[k])
                    .map((k) => ({ label: k, value: kinds[k] ?? 0 }))
                : null
            }
          />
        </div>
      </div>

      <H>Sound playback</H>
      <p className="mb-3 text-xs opacity-60">
        Opt-in, observed unmuted foreground rendering by the browser audio engine. Not proof of
        cabin output or listener presence. Drive and parked audition are separate; historical
        cockpit metrics are not included. Short segments are not necessarily skips.
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        <div className={card}>
          <div className="mb-2 text-xs opacity-60">Drive · observed starts</div>
          <Bars data={t ? top(t.drivePlaybackStarts ?? {}) : null} />
        </div>
        <div className={card}>
          <div className="mb-2 text-xs opacity-60">Parked audition · observed starts</div>
          <Bars data={t ? top(t.auditionPlaybackStarts ?? {}) : null} />
        </div>
        <div className={card}>
          <div className="mb-2 text-xs opacity-60">Drive · rendered minutes</div>
          <Bars
            data={
              t
                ? top(
                    Object.fromEntries(
                      Object.entries(t.drivePlaybackMs ?? {}).map(([k, v]) => [k, v / 60000]),
                    ),
                    8,
                    2,
                  )
                : null
            }
            unit=" m"
          />
        </div>
        <div className={card}>
          <div className="mb-2 text-xs opacity-60">Parked audition · rendered minutes</div>
          <Bars
            data={
              t
                ? top(
                    Object.fromEntries(
                      Object.entries(t.auditionPlaybackMs ?? {}).map(([k, v]) => [k, v / 60000]),
                    ),
                    8,
                    2,
                  )
                : null
            }
            unit=" m"
          />
        </div>
        <div className={card}>
          <div className="mb-2 text-xs opacity-60">Drive · observed segments &lt; 10 s</div>
          <Bars data={t ? top(t.driveShortSegments ?? {}) : null} />
        </div>
        <div className={card}>
          <div className="mb-2 text-xs opacity-60">
            Parked audition · observed segments &lt; 10 s
          </div>
          <Bars data={t ? top(t.auditionShortSegments ?? {}) : null} />
        </div>
      </div>

      <details className="mt-4">
        <summary className="cursor-pointer text-sm opacity-70">
          Historical cockpit metrics (not audio playback)
        </summary>
        <div className="grid gap-3 md:grid-cols-2">
          <div className={card}>
            <div className="mb-2 text-xs opacity-60">Recorded cockpit profile segments</div>
            <Bars data={t ? top(t.plays) : null} />
          </div>
          <div className={card}>
            <div className="mb-2 text-xs opacity-60">Cockpit segment time (min)</div>
            <Bars
              data={
                t
                  ? top(
                      Object.fromEntries(
                        Object.entries(t.listenMs).map(([k, v]) => [k, v / 60000]),
                      ),
                    )
                  : null
              }
              unit=" m"
            />
          </div>
          <div className={card}>
            <div className="mb-2 text-xs opacity-60">Cockpit segments &lt; 10 s</div>
            <Bars data={t ? top(t.quickSkips) : null} />
          </div>
        </div>
      </details>

      <H>Driving controls</H>
      <div className={card}>
        <div className="mb-2 text-xs opacity-60">Shift-mode changes</div>
        <Bars data={t ? top(t.shiftModes) : null} />
      </div>

      <H>Sharing</H>
      <div className="grid grid-cols-3 gap-3">
        <Kpi label="Smiles cards shown" value={reported(t?.smilesShown)} />
        <Kpi
          label="Share / copy / download actions"
          value={reported(t?.smilesShared)}
          hint={
            t?.smilesShown
              ? `${Math.round((t.smilesShared / t.smilesShown) * 100)}% actions / cards`
              : undefined
          }
        />
        <Kpi label="Share-link visits" value={reported(t?.shareVisits)} />
      </div>

      <H>Money</H>
      {!money ? (
        <div className={card}>{loading ? "Loading Stripe…" : "Stripe data unavailable."}</div>
      ) : !money.connected ? (
        <div className={`${card} text-sm opacity-70`}>
          Stripe not connected (no STRIPE_SECRET_KEY on this deployment).
        </div>
      ) : "error" in money ? (
        <div className={`${card} text-sm text-red-400`}>Stripe error: {money.error}</div>
      ) : (
        <>
          <p className="mb-2 text-xs opacity-70">
            Stripe {money.mode} account (all products); charge-date totals less refunds, not MRR or
            accounting revenue. {money.partial ? "Partial: scan limit reached." : ""}
          </p>
          {money.currency !== "EUR" ? (
            <p className="mb-2 text-xs opacity-70">
              EUR totals unavailable: no captured EUR-only charge history or mixed currencies.
            </p>
          ) : null}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Kpi
              label="Active subscriptions"
              value={money.partial ? "~" + money.activeSubscriptions : money.activeSubscriptions}
            />
            <Kpi
              label="Paid one-time checkouts"
              value={money.partial ? "~" + money.lifetimePurchases : money.lifetimePurchases}
            />
            <Kpi
              label="Captured charge balance 30 d"
              value={
                money.revenue30d === null
                  ? "–"
                  : `${money.partial ? "~" : ""}${money.revenue30d.toFixed(2)} EUR`
              }
            />
            <Kpi
              label="Captured charge balance all time"
              value={
                money.revenueAll === null
                  ? "–"
                  : `${money.partial ? "~" : ""}${money.revenueAll.toFixed(2)} EUR`
              }
            />
          </div>
        </>
      )}

      <H>Health</H>
      <div className="grid grid-cols-3 gap-3">
        <Kpi label="Client errors" value={reported(t?.errors)} />
        <Kpi label="Sound load failures" value={reported(t?.soundLoadFails)} />
        <Kpi
          label="Tesla issues"
          value={reported(t?.teslaErrors)}
          hint="errors on Tesla browsers"
        />
      </div>
      <div className={`${card} mt-3`}>
        <div className="mb-2 text-xs opacity-60">Top client error categories</div>
        <Bars data={t ? top(t.topErrors, 6) : null} />
      </div>
      {t && t.test > 0 && (
        <p className="mt-2 text-[11px] opacity-50">{t.test} test event(s) excluded.</p>
      )}

      <H>Feedback by category (up to 500 latest, all dates)</H>
      <div className={card}>
        <Bars
          data={
            data?.feedbackByCategory
              ? Object.entries(data.feedbackByCategory).map(([k, v]) => ({
                  label: (FEEDBACK_CATEGORY_LABEL as Record<string, string>)[k] ?? k,
                  value: v,
                }))
              : null
          }
        />
      </div>

      <H>Broadcast to Messages inbox</H>
      <div className={card}>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={80}
          placeholder="Title, e.g. New: Smiles per Mile"
          className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm"
        />
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={600}
          rows={3}
          placeholder="Message shown in every user's Messages inbox"
          className="mt-2 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm"
        />
        <div className="mt-2 flex items-center justify-between text-[11px] opacity-70">
          <span>Users pick it up within ~1 h (cached). {body.length}/600</span>
          <button
            disabled={busy || title.trim().length < 2 || body.trim().length < 2}
            onClick={() => {
              if (confirm("Send this message to every user's inbox?")) void post({ title, body });
            }}
            className="rounded-full bg-amber-500 px-4 py-1.5 text-sm font-semibold text-black disabled:opacity-40"
          >
            Publish
          </button>
        </div>
        <ul className="mt-4 space-y-2">
          {[...(data?.broadcast ?? [])].reverse().map((m) => (
            <li
              key={m.id}
              className="flex items-start justify-between gap-3 rounded-lg bg-white/[0.03] p-2 text-sm"
            >
              <div>
                <div className="font-medium">{m.title}</div>
                <div className="text-xs opacity-70">{m.body}</div>
                <div className="text-[10px] opacity-40">{new Date(m.at).toLocaleString()}</div>
              </div>
              <button
                onClick={() => {
                  if (confirm("Remove this broadcast?")) void post({ deleteId: m.id });
                }}
                className="text-xs text-red-400"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-4 text-[11px] opacity-40">
        Storage: bounded read-only Vercel Blob scan. The dashboard never compresses or deletes
        telemetry. Legacy totals remain unreconciled.
      </p>
    </section>
  );
}
