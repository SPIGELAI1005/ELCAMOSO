import { useState } from "react";
import { Link } from "@tanstack/react-router";

import { DynamicDriveTrialOffer } from "@/components/dynamic-drive-trial/DynamicDriveTrialOffer";
import {
  usePlanPurchaseActions,
  type PlanPurchaseActions,
} from "@/components/pricing/plan-purchase-actions";
import {
  PURCHASES_CLOSED_COPY,
  useBillingPublicConfig,
  useMonetizationEnabled,
  usePurchasesClosedNotice,
} from "@/lib/billing/use-billing-public-config";
import type { LifetimeSeatStatus } from "@/lib/billing/lifetime-seats";
import type { Locale } from "@/lib/i18n";
import {
  DRIVE_MUSIC_FEATURES,
  DRIVE_PLUS_FEATURES,
  DRIVE_UNLIMITED_FEATURES,
  FREE_PLAN_FEATURES,
  getDriveMusicDisplay,
  getDriveUnlimitedDisplay,
  getDrivePlusDisplay,
  getDrivePlusLifetimeDisplay,
  getFreePlanDisplay,
  isEarlyAdopterOfferActive,
  EARLY_ADOPTER_END_LABEL,
  type BillingDisplayInterval,
} from "@/lib/billing/plan-display";
import {
  BLACK_FRIDAY_LABEL,
  MUSIC_TRIAL_MONTHS,
  isMusicTrialOfferActive,
} from "@/lib/billing/black-friday";
import { DYNAMIC_DRIVE_TRIAL_OFFER_ENABLED } from "@/lib/dynamic-drive-trial/config";
import { cn } from "@/lib/utils";
import { useSettings } from "@/lib/drive/useSettings";
import { t } from "@/lib/i18n";

interface PlansOverviewProps {
  /** When false, show prices and features only - no checkout or trial activation. */
  monetizationEnabled: boolean;
  compact?: boolean;
  returnTo?: string;
  interval?: BillingDisplayInterval;
  /** When "danger", billing-disabled notice uses red (pricing page). */
  billingNoticeTone?: "muted" | "danger";
  /** Purchase controls rendered inside each plan, under that plan's features. */
  purchaseActions?: PlanPurchaseActions;
}

function StrikethroughPrice({ amount, className }: { amount: string; className?: string }) {
  return (
    <span className={cn("relative w-fit text-muted-foreground", className)}>
      {amount}
      <span
        aria-hidden
        className="pointer-events-none absolute top-[52%] left-0 h-[2px] w-full -translate-y-1/2 bg-[#e53935]"
      />
    </span>
  );
}

function PlanPrice({
  listAmount,
  amount,
  suffix,
  size = "large",
  badge,
}: {
  listAmount?: string | undefined;
  amount: string;
  suffix?: string;
  size?: "large" | "compact";
  /** e.g. "-14%" next to the struck-through full price. */
  badge?: string | undefined;
}) {
  const priceClass = size === "compact" ? "text-2xl" : "text-3xl";
  const listClass = size === "compact" ? "text-lg" : "text-xl";

  const showList = Boolean(listAmount && listAmount !== amount);

  return (
    <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
      {showList && listAmount ? <StrikethroughPrice amount={listAmount} className={listClass} /> : null}
      <p className={`font-light ${priceClass}`}>
        {amount}
        {suffix ? (
          <span className={`text-muted-foreground ${size === "compact" ? "text-base" : "text-lg"}`}>
            {" "}
            {suffix}
          </span>
        ) : null}
      </p>
      {badge ? (
        <span
          className="self-center rounded-full bg-[#e53935] px-2 py-0.5 text-[11px] font-medium tracking-[0.08em] text-white"
          data-testid="discount-badge"
        >
          {badge}
        </span>
      ) : null}
    </div>
  );
}

export function PlansBillingIntervalToggle({
  value,
  onChange,
  className,
}: {
  value: BillingDisplayInterval;
  onChange: (value: BillingDisplayInterval) => void;
  className?: string;
}) {
  const { settings } = useSettings();
  const earlyAdopter = isEarlyAdopterOfferActive();
  return (
    <div className={cn("flex flex-col items-end gap-2", className)}>
      <div
        role="group"
        aria-label="Billing interval"
        className="inline-flex rounded-full border border-border p-0.5"
      >
        {(
          [
            { id: "monthly" as const, label: "Monthly" },
            { id: "yearly" as const, label: "Yearly" },
          ] as const
        ).map((option) => {
          const active = value === option.id;
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(option.id)}
              className={cn(
                "h-8 rounded-full px-3.5 text-[10px] tracking-[0.16em] uppercase transition-colors",
                active
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
      {earlyAdopter ? (
        <p className="text-xs text-[#e53935]">
          {t(settings.language, "pricing.earlyAdopterLimited").replace(
            "{date}",
            EARLY_ADOPTER_END_LABEL,
          )}
        </p>
      ) : null}
    </div>
  );
}

/** Informational Free / Drive+ pricing - checkout gated separately. */
/** Live seat counter from the real Lifetime purchase count. Renders nothing when unknown. */
export function LifetimeSeatsCounter({
  seats,
  language,
}: {
  seats: LifetimeSeatStatus | null | undefined;
  language: Locale;
}) {
  if (!seats) return null;
  const fill = (key: string) =>
    t(language, key).replace("{left}", String(seats.left)).replace("{limit}", String(seats.limit));
  return (
    <p
      data-testid="lifetime-seats"
      data-sold-out={seats.soldOut ? "true" : "false"}
      className={cn(
        "mt-3 flex w-fit rounded-full border px-3 py-1 text-[10px] tracking-[0.18em] uppercase",
        seats.soldOut
          ? "border-muted-foreground/40 text-muted-foreground"
          : "border-[#e53935]/60 text-[#e53935]",
      )}
    >
      {seats.soldOut ? fill("pricing.lifetimeSoldOut") : fill("pricing.lifetimeSeatsLeft")}
    </p>
  );
}

export function PlansOverview({
  monetizationEnabled,
  compact = false,
  returnTo = "/",
  interval = "yearly",
  billingNoticeTone = "muted",
  purchaseActions,
}: PlansOverviewProps) {
  const free = getFreePlanDisplay();
  const drivePlus = getDrivePlusDisplay(interval);
  const drivePlusSuffix = interval === "monthly" ? "/ month" : "/ year";
  const lifetime = getDrivePlusLifetimeDisplay();
  const lifetimeSeats = useBillingPublicConfig().data?.lifetimeSeats ?? null;
  const music = getDriveMusicDisplay(interval);
  const musicYearly = getDriveMusicDisplay("yearly");
  const unlimited = getDriveUnlimitedDisplay(interval);
  const unlimitedYearly = getDriveUnlimitedDisplay("yearly");
  const musicTrial = isMusicTrialOfferActive();
  const { settings } = useSettings();
  const language = settings.language;

  return (
    <>
      <div className="divide-y divide-border border-y border-border">
        <div className={compact ? "py-8" : "border-b border-border py-12"}>
          <p className="text-xs tracking-[0.2em] text-muted-foreground uppercase">Free</p>
          <p className="mt-3 text-2xl font-light">Feel it.</p>
          <PlanPrice amount={free.amount} size={compact ? "compact" : "large"} />
          <ul className={`space-y-3 text-sm text-muted-foreground ${compact ? "mt-4" : "mt-8"}`}>
            {(compact ? FREE_PLAN_FEATURES.slice(0, 2) : FREE_PLAN_FEATURES).map((feature) => (
              <li key={feature}>{feature}</li>
            ))}
          </ul>
          {!compact ? (
            <p className="mt-4 text-sm text-muted-foreground">
              A complete first journey from motion to music. No card required.
            </p>
          ) : null}
          {purchaseActions?.free}
        </div>
        <div className={compact ? "py-8" : "py-12"} id="drive-plus" data-testid="plan-drive-plus">
          <p className="text-xs tracking-[0.2em] text-muted-foreground uppercase">Drive+</p>
          <p className="mt-3 text-2xl font-light">Every engine sound.</p>
          <PlanPrice
            listAmount={drivePlus.listAmount}
            amount={drivePlus.amount}
            suffix={drivePlusSuffix}
            size={compact ? "compact" : "large"}
            badge={drivePlus.badge}
          />
          {drivePlus.badge ? (
            <p className="mt-2 text-xs tracking-[0.12em] text-muted-foreground uppercase">
              {t(language, "pricing.earlyAdopterOff")
                .replace("{percent}", drivePlus.badge.slice(1))
                .replace("{date}", EARLY_ADOPTER_END_LABEL)}
            </p>
          ) : null}
          <p className="mt-2 text-sm text-muted-foreground">
            {interval === "monthly"
              ? "Billed monthly. Cancel anytime."
              : `${drivePlus.equivalentMonthly} per month, billed yearly`}
          </p>
          <ul className={`space-y-3 text-sm text-muted-foreground ${compact ? "mt-4" : "mt-10"}`}>
            {(compact ? DRIVE_PLUS_FEATURES.slice(0, 3) : DRIVE_PLUS_FEATURES).map((feature) => (
              <li key={feature}>{feature}</li>
            ))}
          </ul>
          {purchaseActions?.drivePlus}
        </div>
        <div className={compact ? "py-8" : "py-12"} id="drive-music" data-testid="plan-drive-music">
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-xs tracking-[0.2em] text-muted-foreground uppercase">
              Drive the Music
            </p>
            {musicTrial ? (
              <span
                className="rounded-full border border-[#e53935] px-2.5 py-0.5 text-[10px] tracking-[0.16em] text-[#e53935] uppercase"
                data-testid="music-trial-badge"
              >
                Until {BLACK_FRIDAY_LABEL} · {MUSIC_TRIAL_MONTHS} months free
              </span>
            ) : null}
          </div>
          <p className="mt-3 text-2xl font-light">Every music profile.</p>
          <PlanPrice
            listAmount={music.listAmount}
            amount={music.amount}
            suffix={drivePlusSuffix}
            size={compact ? "compact" : "large"}
            badge={music.badge}
          />
          {music.badge ? (
            <p className="mt-2 text-xs tracking-[0.12em] text-muted-foreground uppercase">
              {t(language, "pricing.earlyAdopterOff")
                .replace("{percent}", music.badge.slice(1))
                .replace("{date}", EARLY_ADOPTER_END_LABEL)}
            </p>
          ) : null}
          {musicTrial ? (
            <p className="mt-2 text-sm text-muted-foreground">
              Start before {BLACK_FRIDAY_LABEL} and the first {MUSIC_TRIAL_MONTHS} months are free.
              Then{" "}
              {interval === "monthly"
                ? `${music.amount} per month`
                : `${musicYearly.amount} per year, billed yearly`}
              . Cancel anytime during the trial.
            </p>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              {interval === "monthly"
                ? "Billed monthly. Cancel anytime."
                : `${musicYearly.equivalentMonthly} per month, billed yearly`}
            </p>
          )}
          <ul className={`space-y-3 text-sm text-muted-foreground ${compact ? "mt-4" : "mt-10"}`}>
            {(compact ? DRIVE_MUSIC_FEATURES.slice(0, 3) : DRIVE_MUSIC_FEATURES).map((feature) => (
              <li key={feature}>{feature}</li>
            ))}
          </ul>
          {purchaseActions?.music}
        </div>
        <div
          className={compact ? "py-8" : "py-12"}
          id="drive-unlimited"
          data-testid="plan-drive-unlimited"
        >
          <p className="text-xs tracking-[0.2em] text-muted-foreground uppercase">
            Drive Unlimited
          </p>
          <p className="mt-3 text-2xl font-light">Every engine. Every song.</p>
          <PlanPrice
            listAmount={unlimited.listAmount}
            amount={unlimited.amount}
            suffix={drivePlusSuffix}
            size={compact ? "compact" : "large"}
            badge={unlimited.badge}
          />
          <p className="mt-2 text-xs tracking-[0.12em] text-muted-foreground uppercase">
            Drive+ and Drive the Music together
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            {interval === "monthly"
              ? "Billed monthly. Cancel anytime."
              : `${unlimitedYearly.equivalentMonthly} per month, billed yearly`}
          </p>
          <ul className={`space-y-3 text-sm text-muted-foreground ${compact ? "mt-4" : "mt-10"}`}>
            {(compact ? DRIVE_UNLIMITED_FEATURES.slice(0, 2) : DRIVE_UNLIMITED_FEATURES).map(
              (feature) => (
                <li key={feature}>{feature}</li>
              ),
            )}
          </ul>
          {purchaseActions?.unlimited}
        </div>
        <div className={compact ? "py-8" : "py-12"} data-testid="plan-lifetime">
          <p className="text-xs tracking-[0.2em] text-muted-foreground uppercase">
            {t(language, "pricing.lifetimeLabel")}
          </p>
          <p className="mt-3 text-2xl font-light">{t(language, "pricing.lifetimeTagline")}</p>
          <PlanPrice
            listAmount={lifetime.listAmount}
            amount={lifetime.amount}
            suffix={t(language, "pricing.lifetimeOnce")}
            size={compact ? "compact" : "large"}
            badge={lifetime.badge}
          />
          {lifetime.badge ? (
            <p className="mt-2 text-xs tracking-[0.12em] text-muted-foreground uppercase">
              {t(language, "pricing.lifetimeDiscount").replace("{date}", EARLY_ADOPTER_END_LABEL)}
            </p>
          ) : null}
          <p className="mt-4 text-sm text-muted-foreground">
            {t(language, "pricing.lifetimeBody")}
          </p>
          <p className="mt-3 text-sm text-[#e53935]" data-testid="lifetime-payback">
            {t(language, "pricing.lifetimePayback")}
          </p>
          <LifetimeSeatsCounter seats={lifetimeSeats} language={language} />
          {purchaseActions?.lifetime}
        </div>
      </div>
      {monetizationEnabled && DYNAMIC_DRIVE_TRIAL_OFFER_ENABLED ? (
        <div className="mt-10 flex flex-col items-start gap-4">
          <DynamicDriveTrialOffer returnTo={returnTo} />
        </div>
      ) : null}
    </>
  );
}

export function LandingPlansSection() {
  const monetizationEnabled = useMonetizationEnabled();
  const purchasesClosed = usePurchasesClosedNotice();
  const [interval, setInterval] = useState<BillingDisplayInterval>("monthly");
  const purchaseActions = usePlanPurchaseActions(interval, "home", "/");

  return (
    <section className="mx-auto w-full max-w-3xl px-6 py-16 sm:px-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-3xl font-light">Plans</h2>
        <PlansBillingIntervalToggle value={interval} onChange={setInterval} />
      </div>
      {purchasesClosed ? (
        <p className="mt-4 text-sm font-medium text-red-500" data-testid="home-purchases-note">
          {PURCHASES_CLOSED_COPY}
        </p>
      ) : null}
      <div className="mt-10">
        <PlansOverview
          monetizationEnabled={monetizationEnabled}
          compact
          returnTo="/"
          interval={interval}
          billingNoticeTone="danger"
          purchaseActions={purchaseActions}
        />
      </div>
      <Link
        to="/pricing"
        className="mt-8 inline-block text-[11px] tracking-[0.24em] text-muted-foreground uppercase hover:text-foreground"
      >
        See plans
      </Link>
    </section>
  );
}
