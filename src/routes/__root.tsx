import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { BrandNav } from "@/components/BrandNav";
import { RecentSoundsBridge } from "@/components/RecentSoundsBridge";
import { PrimaryBottomNav } from "@/components/PrimaryBottomNav";
import { MiniPlayer } from "@/components/MiniPlayer";
import { deliverPendingDrive, refreshBroadcast } from "@/lib/inbox/inbox";
import { installAnalytics } from "@/lib/analytics/track";
import { SessionBridge } from "@/components/SessionBridge";
import { DeviceLinkBridge } from "@/components/account/DeviceLinkBridge";
import { VehicleTelemetryBridge } from "@/components/VehicleTelemetryBridge";
import { InstallPrompt } from "@/components/InstallPrompt";
import { PlaybackAnalyticsBridge } from "@/components/PlaybackAnalyticsBridge";
import { TelemetryBridge } from "@/components/TelemetryBridge";
import { SiteFooter } from "@/components/SiteFooter";
import { CookieConsent } from "@/components/CookieConsent";
import { VercelAnalytics } from "@/components/VercelAnalytics";
import { DynamicDriveSessionBridge } from "@/components/DynamicDriveSessionBridge";
import { DynamicDriveTrialBridge } from "@/components/DynamicDriveTrialBridge";
import { EntitlementEnforcer } from "@/components/EntitlementEnforcer";
import { ChristmasGuestBridge } from "@/components/ChristmasGuestBridge";
import { DriveSpecialCapBridge } from "@/components/DriveSpecialCapBridge";
import { GuestTrialBridge } from "@/components/GuestTrialBridge";
import { MidnightRaveGuestBridge } from "@/components/MidnightRaveGuestBridge";
import { BlackFridayWelcomeModal } from "@/components/BlackFridayWelcomeModal";
import { AccountProvider } from "@/lib/account/AccountProvider";
import { EntitlementsProvider } from "@/lib/entitlements/EntitlementsProvider";
import { useSessionSelector } from "@/lib/store/session-store";

import appCss from "../styles.css?url";
import { reportRuntimeError } from "../lib/runtime-error-reporting";
import { SEO_CONFIG, isSeoPreviewDeployment, seoHtmlLang } from "@/lib/seo";
import { ResumePendingCheckout } from "@/components/billing/ResumePendingCheckout";
import { SmileReferralBridge } from "@/components/smiles/SmileRewards";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error: raw, reset }: { error: unknown; reset: () => void }) {
  const error = raw instanceof Error ? raw : new Error(String(raw));
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportRuntimeError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: SEO_CONFIG.defaultTitle },
      { name: "description", content: SEO_CONFIG.defaultDescription },
      { name: "theme-color", content: "#000000" },
      { name: "apple-mobile-web-app-title", content: SEO_CONFIG.siteName },
      { property: "og:site_name", content: SEO_CONFIG.siteName },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: SEO_CONFIG.twitterCard },
      ...(isSeoPreviewDeployment() ? [{ name: "robots", content: "noindex, nofollow" }] : []),
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/svg+xml", href: "/icon.svg" },
      { rel: "icon", type: "image/png", href: "/favicon.png" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

/** Closes header <details> menus on outside click / Escape even before React hydrates. */
const DESKTOP_NAV_DISMISS_SCRIPT = `(function(){
  if (window.__elcamosoDesktopNavDismiss) return;
  function close(except){
    document.querySelectorAll("details[data-nav-group]").forEach(function(node){
      if (except && node === except) return;
      node.open = false;
    });
  }
  var onPointerDown = function(event){
    var target = event.target;
    if (!(target instanceof Element)) return;
    close(target.closest("details[data-nav-group]"));
  };
  var onKeyDown = function(event){
    if (event.key !== "Escape") return;
    var target = event.target;
    var active = target instanceof Element ? target.closest("details[data-nav-group][open]") : null;
    close(null);
    if (active) {
      event.preventDefault();
      requestAnimationFrame(function(){
        if (active.isConnected && !active.open) {
          var summary = active.querySelector("summary");
          if (summary) summary.focus({preventScroll: true});
        }
      });
    }
  };
  document.addEventListener("pointerdown", onPointerDown, true);
  document.addEventListener("keydown", onKeyDown);
  window.__elcamosoDesktopNavDismiss = { onPointerDown: onPointerDown, onKeyDown: onKeyDown };
})();`;

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang={seoHtmlLang()}>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <script dangerouslySetInnerHTML={{ __html: DESKTOP_NAV_DISMISS_SCRIPT }} />
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const onRumoso = pathname === "/rumoso" || pathname.startsWith("/rumoso/") || pathname === "/run";
  const showMiniPlayer = pathname !== "/" && !onRumoso;
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <AccountProvider>
        <EntitlementsProvider>
          <div
            id="app-root"
            className="flex min-h-svh flex-col"
            data-hydrated={hydrated ? "true" : "false"}
          >
            <SessionBridge />
            <ResumePendingCheckout />
            <DeviceLinkBridge />
            <EntitlementEnforcer />
            <GuestTrialBridge />
            <MidnightRaveGuestBridge />
            <DriveSpecialCapBridge />
            <ChristmasGuestBridge />
            <BlackFridayWelcomeModal />
            <DynamicDriveSessionBridge />
            <DynamicDriveTrialBridge />
            <VehicleTelemetryBridge />
            <TelemetryBridge />
            <RecentSoundsBridge />
            <PlaybackAnalyticsBridge />
            {onRumoso ? null : <BrandNav />}
            <AppChrome showMiniPlayer={showMiniPlayer} standalone={onRumoso} />
            <CookieConsent />
            <VercelAnalytics />
          </div>
        </EntitlementsProvider>
      </AccountProvider>
    </QueryClientProvider>
  );
}

function AppChrome({
  showMiniPlayer,
  standalone = false,
}: {
  showMiniPlayer: boolean;
  standalone?: boolean;
}) {
  useEffect(() => {
    // Deliver a drive left unfinished when the tab was closed (drive route handles its own pop-up).
    if (!window.location.pathname.startsWith("/drive")) void deliverPendingDrive();
    installAnalytics();
    void refreshBroadcast();
  }, []);
  const { safetyMode } = useSessionSelector((snap) => ({ safetyMode: snap.safetyMode }));
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const onDrive = pathname === "/drive" || pathname.startsWith("/drive/");
  const hideTop = safetyMode && onDrive;
  const padTop =
    standalone || hideTop
      ? "pt-[env(safe-area-inset-top,0px)]"
      : "pt-[calc(3.85rem+env(safe-area-inset-top,0px))] sm:pt-[calc(4.4rem+env(safe-area-inset-top,0px))]";
  const padBottom =
    standalone || (safetyMode && onDrive)
      ? "pb-[env(safe-area-inset-bottom,0px)]"
      : "pb-[calc(3.5rem+env(safe-area-inset-bottom,0px))] md:pb-0";

  return (
    <div className={`flex flex-1 flex-col ${padTop} ${padBottom}`}>
      {showMiniPlayer ? <MiniPlayer /> : null}
      {standalone ? null : <InstallPrompt />}
      {standalone ? null : <SmileReferralBridge />}
      <div className="flex-1">
        <Outlet />
      </div>
      {standalone ? null : <SiteFooter />}
      {standalone ? null : <PrimaryBottomNav />}
    </div>
  );
}
