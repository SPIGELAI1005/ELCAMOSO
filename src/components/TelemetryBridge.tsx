import { useEffect, useRef } from "react";
import { useRouterState } from "@tanstack/react-router";
import { trackEvent } from "@/lib/telemetry/analytics";
import { installCrashReporting } from "@/lib/telemetry/crashes";

/** Retain local diagnostics/events. Usage Insights handles app reporting;
 * the old process-local upload never fed a dashboard. */
export function TelemetryBridge() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const lastGarage = useRef(false);
  useEffect(() => {
    installCrashReporting();
    try {
      localStorage.removeItem("elcamoso.telemetry.queue");
    } catch {
      /* blocked storage */
    }
  }, []);
  useEffect(() => {
    if (pathname === "/garage" && !lastGarage.current) {
      lastGarage.current = true;
      trackEvent("garage_open");
    }
    if (pathname !== "/garage") lastGarage.current = false;
  }, [pathname]);
  return null;
}
