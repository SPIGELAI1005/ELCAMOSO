import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";

import {
  notifySmilesChanged,
  SmileLevelRing,
  useActiveTheme,
} from "@/components/smiles/SmileRewards";
import { SmileLeaderboard } from "@/components/smiles/SmileLeaderboard";
import { SmileSymbol } from "@/components/smiles/SmilesSymbols";
import { useAccount } from "@/lib/account/AccountProvider";
import {
  challengeEligibleAt,
  DAILY_SMILE_CAP,
  JOURNEY_SMILES,
  REFERRAL_BONUS,
  INVITE_MAX_MONTHS,
  LEVEL_UNLOCK_LINES,
  SMILE_LEVELS,
  SMILE_SHOP,
  type ShopItem,
} from "@/lib/smiles/rewards";
import { redeemSmileItemFn, setSmileThemeFn } from "@/lib/smiles/rewards-server-fns";
import { inviteShareMessage, shareIntentLinks } from "@/lib/smiles/share";
import { CARD_THEMES, DEFAULT_THEME_ID, saveLocalTheme } from "@/lib/smiles/themes";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/smile-shop")({
  component: SmileShopPage,
  head: () => ({ meta: [{ title: "Smile Shop - ELCAMOSO" }] }),
});

const card = "rounded-3xl border border-white/10 bg-white/[0.03] p-5";

function SmileShopPage() {
  const { isAuthenticated } = useAccount();
  const { theme: active, status, loading } = useActiveTheme();
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);

  async function redeem(item: ShopItem) {
    setBusy(item.id);
    setNote(null);
    try {
      const r = await redeemSmileItemFn({ data: { itemId: item.id } });
      if (r.ok) {
        notifySmilesChanged();
        setNote(`${item.name} is yours. Enjoy the grin.`);
      } else setNote(r.error);
    } catch {
      setNote("Could not redeem right now.");
    } finally {
      setBusy(null);
    }
  }

  async function pickTheme(id: string) {
    saveLocalTheme(id);
    notifySmilesChanged();
    try {
      await setSmileThemeFn({ data: { themeId: id } });
      notifySmilesChanged();
    } catch {
      /* local fallback already applied */
    }
  }

  const refLink = status.refCode ? `https://www.elcamoso.com/?ref=${status.refCode}` : null;
  const inviteText = refLink ? inviteShareMessage(refLink) : "";
  const inviteLinks = refLink ? shareIntentLinks(inviteText, refLink) : null;

  async function copyRefLink() {
    if (!refLink) return;
    setCopyError(null);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(refLink);
      } else {
        const el = document.createElement("textarea");
        el.value = refLink;
        el.setAttribute("readonly", "");
        el.style.position = "fixed";
        el.style.left = "-9999px";
        document.body.appendChild(el);
        el.select();
        const ok = document.execCommand("copy");
        el.remove();
        if (!ok) throw new Error("copy");
      }
      setCopied(true);
    } catch {
      try {
        const el = document.createElement("textarea");
        el.value = refLink;
        el.setAttribute("readonly", "");
        el.style.position = "fixed";
        el.style.left = "-9999px";
        document.body.appendChild(el);
        el.select();
        const ok = document.execCommand("copy");
        el.remove();
        if (!ok) throw new Error("copy");
        setCopied(true);
      } catch {
        setCopied(false);
        setCopyError("Could not copy. Long-press the link to copy it.");
      }
    }
  }

  async function shareInvite() {
    if (!refLink) return;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "Join me on ELCAMOSO", text: inviteText, url: refLink });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    window.open(shareIntentLinks(inviteText, refLink).whatsapp, "_blank", "noopener,noreferrer");
  }

  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 px-5 py-10">
      <header className="flex flex-col items-center text-center">
        <SmileSymbol className="h-12 w-auto text-white" />
        <h1 className="mt-3 text-3xl font-light tracking-tight">Smile Shop</h1>
        <p className="mt-1 text-sm text-muted-foreground">Drive. Grin. Spend the grins.</p>
      </header>

      <section
        className={cn(card, "flex flex-col items-center gap-3 sm:flex-row sm:justify-between")}
      >
        {isAuthenticated ? (
          <SmileLevelRing status={status} loading={loading} />
        ) : (
          <p className="text-sm text-muted-foreground">Sign in to collect daily journey Smiles.</p>
        )}
        <div className="text-xs leading-relaxed text-muted-foreground sm:text-right">
          <div>First eligible completed journey: up to {JOURNEY_SMILES} daily Smiles</div>
          <div>Extra trips, longer drives, speed and sharing add no points.</div>
          <div>
            Bring a friend: up to {REFERRAL_BONUS} Smiles for each of your first {INVITE_MAX_MONTHS}{" "}
            qualifying friends; they get 1 month Drive+, you earn up to {INVITE_MAX_MONTHS}.
          </div>
          <div>Up to {DAILY_SMILE_CAP} total daily Smiles (Founder multiplier 1.5×)</div>
        </div>
      </section>

      <section
        data-testid="monthly-challenge"
        className="rounded-3xl border border-[#e53935]/40 bg-[radial-gradient(ellipse_at_0%_0%,rgba(229,57,53,0.22),transparent_60%)] p-5"
      >
        <div className="text-[10px] tracking-[0.28em] text-[#e53935] uppercase">
          Monthly challenge
        </div>
        <div className="mt-1 text-lg font-light">A new creative challenge is in development</div>
        <div className="text-xs text-muted-foreground">
          No competition based on driving speed or intensity.
          {isAuthenticated && challengeEligibleAt(status.level.name)
            ? " You're eligible."
            : " Reach Grinner to enter."}
        </div>
      </section>

      {note ? <p className="text-center text-sm text-foreground/90">{note}</p> : null}

      <section className="grid gap-3 sm:grid-cols-2">
        {SMILE_SHOP.map((item) => {
          const owned = status.owned.includes(item.id);
          const short = item.cost > 0 && status.balance < item.cost;
          const included = Boolean(item.unlockLevel && owned);
          return (
            <div
              key={item.id}
              data-testid={`shop-${item.id}`}
              className={cn(card, "flex flex-col")}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-base font-light">{item.name}</div>
                  <div className="text-xs text-muted-foreground">{item.blurb}</div>
                  {item.unlockLevel ? (
                    <div className="mt-1 text-[11px] tracking-[0.14em] text-[#e53935] uppercase">
                      {owned ? `Unlocked at ${item.unlockLevel}` : `Unlocks at ${item.unlockLevel}`}
                    </div>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-1.5 tabular-nums">
                  {included || item.cost <= 0 ? (
                    <span className="text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
                      {included ? "Free" : "Level"}
                    </span>
                  ) : (
                    <>
                      <SmileSymbol className="h-4 w-auto text-white" />
                      {item.cost.toLocaleString("en")}
                    </>
                  )}
                </div>
              </div>
              <button
                type="button"
                disabled={
                  !isAuthenticated ||
                  item.soon ||
                  owned ||
                  included ||
                  short ||
                  item.cost <= 0 ||
                  busy != null
                }
                onClick={() => void redeem(item)}
                className="mt-4 h-10 rounded-full border border-border text-[11px] tracking-[0.2em] uppercase transition-colors enabled:hover:border-[#e53935] disabled:opacity-45"
              >
                {item.soon
                  ? "Coming soon"
                  : owned || included
                    ? "Yours"
                    : item.cost <= 0
                      ? `Reach ${item.unlockLevel}`
                      : busy === item.id
                        ? "..."
                        : short
                          ? "Keep driving"
                          : "Redeem"}
              </button>
            </div>
          );
        })}
      </section>

      <section className={card} data-testid="theme-picker">
        <div className="text-lg font-light">Card theme</div>
        <div className="text-xs text-muted-foreground">
          Your Smiles cards and share images wear it.
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {CARD_THEMES.map((t) => {
            const owned = t.id === DEFAULT_THEME_ID || status.owned.includes(t.id);
            const on = active.id === t.id;
            return (
              <button
                key={t.id}
                type="button"
                disabled={!owned}
                onClick={() => void pickTheme(t.id)}
                style={{ background: t.css, borderColor: on ? "#e53935" : t.border }}
                className={cn(
                  "flex h-20 flex-col justify-end rounded-2xl border-2 p-3 text-left disabled:opacity-40",
                )}
              >
                <span className="text-sm text-white">{t.name}</span>
                <span className="text-[10px] tracking-[0.18em] text-white/70 uppercase">
                  {on ? "Active" : owned ? "Use" : "Locked"}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <SmileLeaderboard onNote={setNote} />

      {refLink ? (
        <section className={card}>
          <div className="text-lg font-light">
            Bring a friend: they get 1 month Drive+ free, you earn up to 6 months.
          </div>
          <div className="text-xs text-muted-foreground">
            After their first real drive. Plus +100 smiles for you (150 if you're a Founder).
          </div>
          <div className="mt-1 text-xs text-[#e53935]" data-testid="invite-months">
            {status.inviteMonths} of {INVITE_MAX_MONTHS} free months earned
          </div>
          <div className="mt-1 break-all text-xs text-muted-foreground">{refLink}</div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void copyRefLink()}
              className="h-10 rounded-full border border-border px-5 text-[11px] tracking-[0.2em] uppercase"
            >
              {copied ? "Copied" : "Copy link"}
            </button>
            <button
              type="button"
              onClick={() => void shareInvite()}
              className="h-10 rounded-full border border-border px-5 text-[11px] tracking-[0.2em] uppercase"
            >
              Share
            </button>
          </div>
          {inviteLinks ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <a
                href={inviteLinks.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center rounded-full border border-border px-5 text-[11px] tracking-[0.2em] uppercase"
              >
                WhatsApp
              </a>
              <a
                href={inviteLinks.x}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center rounded-full border border-border px-5 text-[11px] tracking-[0.2em] uppercase"
              >
                X
              </a>
              <a
                href={inviteLinks.facebook}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center rounded-full border border-border px-5 text-[11px] tracking-[0.2em] uppercase"
              >
                Facebook
              </a>
              <a
                href={`mailto:?subject=${encodeURIComponent("Join me on ELCAMOSO")}&body=${encodeURIComponent(inviteText)}`}
                className="inline-flex h-10 items-center rounded-full border border-border px-5 text-[11px] tracking-[0.2em] uppercase"
              >
                Email
              </a>
            </div>
          ) : null}
          {copyError ? <p className="mt-2 text-xs text-[#e53935]">{copyError}</p> : null}
          <div className="mt-2 text-[11px] text-muted-foreground">
            <Link to="/legal/rewards" className="underline-offset-2 hover:underline">
              Terms apply
            </Link>
          </div>
        </section>
      ) : null}

      <section className={card}>
        <div className="text-lg font-light">Levels</div>
        <ul className="mt-2 grid grid-cols-2 gap-1 text-sm sm:grid-cols-5">
          {SMILE_LEVELS.map((l) => (
            <li key={l.name} className={cn(status.level.name === l.name && "text-[#e53935]")}>
              <div>
                {l.name}{" "}
                <span className="text-muted-foreground tabular-nums">
                  {l.min.toLocaleString("en")}
                </span>
              </div>
              <div className="text-[11px] leading-snug text-muted-foreground">
                {LEVEL_UNLOCK_LINES[l.name]}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <p className="text-center text-[11px] text-muted-foreground">
        Smiles have no cash value.{" "}
        <Link
          to="/legal/rewards"
          data-testid="shop-terms"
          className="underline-offset-2 hover:underline"
        >
          Founders, Crew &amp; Rewards Terms
        </Link>
      </p>
    </main>
  );
}
