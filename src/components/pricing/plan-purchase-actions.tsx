import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";

import { DrivePlusCheckoutButton } from "@/components/DrivePlusCheckoutButton";
import { SwitchToYearlyButton } from "@/components/SwitchToYearlyButton";
import { useBillingPublicConfig } from "@/lib/billing/use-billing-public-config";
import { MUSIC_TRIAL_MONTHS, isMusicTrialOfferActive } from "@/lib/billing/black-friday";
import {
  getDriveMusicDisplay,
  type BillingDisplayInterval,
} from "@/lib/billing/plan-display";
import { useEntitlements } from "@/lib/entitlements/useEntitlements";
import { useSettings } from "@/lib/drive/useSettings";
import { t } from "@/lib/i18n";

export interface PlanPurchaseActions {
  free?: ReactNode;
  drivePlus?: ReactNode;
  music?: ReactNode;
  unlimited?: ReactNode;
  lifetime?: ReactNode;
}

const purchaseButtonClass =
  "mt-8 inline-flex h-12 w-full items-center justify-center rounded-full bg-primary px-8 text-[11px] tracking-[0.2em] text-primary-foreground uppercase transition-opacity hover:opacity-90 sm:w-auto";

const purchaseButtonClassFlush =
  "inline-flex h-12 w-full items-center justify-center rounded-full bg-primary px-8 text-[11px] tracking-[0.2em] text-primary-foreground uppercase transition-opacity hover:opacity-90 sm:w-auto";

function PaidOrderBlock({
  planName,
  trialNote,
  children,
}: {
  planName: string;
  trialNote?: string | null;
  children: ReactNode;
}) {
  return (
    <div className="mt-8 w-full">
      <p className="mb-2 text-[11px] tracking-[0.18em] text-muted-foreground uppercase">{planName}</p>
      {trialNote ? (
        <p className="mb-3 text-[11px] leading-relaxed text-muted-foreground">{trialNote}</p>
      ) : null}
      {children}
    </div>
  );
}


const openDriveClass =
  "mt-8 inline-flex h-12 min-w-[11.5rem] items-center justify-center rounded-full border border-foreground/20 px-8 text-[11px] tracking-[0.2em] text-foreground uppercase transition hover:border-foreground/40";

function OpenDriveInPlan() {
  return (
    <Link to="/drive" className={openDriveClass}>
      Open Drive
    </Link>
  );
}

function ManagePlanLink() {
  return (
    <Link to="/settings" search={{ workspace: "plan" }} className={purchaseButtonClass}>
      Manage plan
    </Link>
  );
}

function PackageNotReady() {
  return (
    <p className="mt-8 text-sm text-muted-foreground">
      Checkout for this package is not connected yet.
    </p>
  );
}

/** Purchase controls for each plan card. Absent while purchases are switched off. */
export function usePlanPurchaseActions(
  interval: BillingDisplayInterval,
  source: string,
  returnTo = "/pricing",
): PlanPurchaseActions | undefined {
  const billingQuery = useBillingPublicConfig();
  const { plan } = useEntitlements();
  const { settings } = useSettings();
  const monetizationEnabled = billingQuery.data?.monetizationEnabled ?? false;
  const billingAvailable = billingQuery.data?.available ?? false;
  const lifetimeAvailable = billingQuery.data?.lifetimeAvailable ?? false;
  const hasPaidPlan = plan !== "FREE";
  const musicReady =
    interval === "monthly"
      ? (billingQuery.data?.musicMonthlyAvailable ?? billingQuery.data?.musicAvailable ?? false)
      : (billingQuery.data?.musicYearlyAvailable ?? billingQuery.data?.musicAvailable ?? false);
  const unlimitedReady =
    interval === "monthly"
      ? (billingQuery.data?.unlimitedMonthlyAvailable ??
        billingQuery.data?.unlimitedAvailable ??
        false)
      : (billingQuery.data?.unlimitedYearlyAvailable ??
        billingQuery.data?.unlimitedAvailable ??
        false);

  if (!monetizationEnabled) return undefined;

  return {
    free: <OpenDriveInPlan />,
    drivePlus: hasPaidPlan ? (
      <div className="mt-8 space-y-3">
        <ManagePlanLink />
        <SwitchToYearlyButton />
      </div>
    ) : billingAvailable ? (
      <PaidOrderBlock planName={interval === "monthly" ? "Drive+ · monthly" : "Drive+ · annual"}>
        <DrivePlusCheckoutButton
          interval={interval}
          label={t(settings.language, "pricing.orderAndPay")}
          source={source}
          returnTo={returnTo}
          className={purchaseButtonClassFlush}
        />
      </PaidOrderBlock>
    ) : null,
    music: hasPaidPlan ? (
      <div className="mt-8">
        <SwitchToYearlyButton />
      </div>
    ) : billingAvailable ? (
      musicReady ? (
        <PaidOrderBlock
          planName={
            interval === "monthly" ? "Drive the Music · monthly" : "Drive the Music · annual"
          }
          trialNote={
            isMusicTrialOfferActive()
              ? t(settings.language, "pricing.musicTrialThenPay")
                  .replace("{months}", String(MUSIC_TRIAL_MONTHS))
                  .replace("{price}", getDriveMusicDisplay(interval).amount)
              : null
          }
        >
          <DrivePlusCheckoutButton
            plan="drive_music"
            interval={interval}
            returnTo={returnTo}
            label={t(settings.language, "pricing.orderAndPay")}
            source={source}
            className={purchaseButtonClassFlush}
          />
        </PaidOrderBlock>
      ) : (
        <PackageNotReady />
      )
    ) : null,
    unlimited: hasPaidPlan ? null : billingAvailable ? (
      unlimitedReady ? (
        <PaidOrderBlock
          planName={interval === "monthly" ? "Drive Unlimited · monthly" : "Drive Unlimited · annual"}
        >
          <DrivePlusCheckoutButton
            plan="drive_unlimited"
            interval={interval}
            returnTo={returnTo}
            label={t(settings.language, "pricing.orderAndPay")}
            source={source}
            className={purchaseButtonClassFlush}
          />
        </PaidOrderBlock>
      ) : (
        <PackageNotReady />
      )
    ) : null,
    lifetime: hasPaidPlan ? null : billingAvailable ? (
      lifetimeAvailable ? (
        <div className="w-full">
          <PaidOrderBlock planName={t(settings.language, "pricing.lifetimeCta")}>
            <DrivePlusCheckoutButton
              interval="lifetime"
              label={t(settings.language, "pricing.orderAndPayOnce")}
              source={source}
              returnTo={returnTo}
              className={purchaseButtonClassFlush}
            />
          </PaidOrderBlock>
          <p className="mt-3 text-xs text-muted-foreground">
            {t(settings.language, "pricing.lifetimeSubscriptionNote")}
          </p>
        </div>
      ) : (
        <PackageNotReady />
      )
    ) : null,
  };
}
