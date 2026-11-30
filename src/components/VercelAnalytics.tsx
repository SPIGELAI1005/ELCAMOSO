import { Analytics } from "@vercel/analytics/react";
import { useEffect, useState } from "react";

import { allowsOptionalAnalytics, readCookieConsent } from "@/lib/legal/cookie-consent";

/**
 * Loads Vercel Analytics only after the visitor explicitly accepts optional cookies.
 * Essential-only consent (or no choice yet) does not load the script.
 */
export function VercelAnalytics() {
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    const sync = () => setAllowed(allowsOptionalAnalytics(readCookieConsent()));
    sync();
    window.addEventListener("elcamoso:cookie-consent", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("elcamoso:cookie-consent", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  if (!allowed) return null;
  return <Analytics />;
}
