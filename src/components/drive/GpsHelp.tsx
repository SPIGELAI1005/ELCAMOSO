import { ChevronDown } from "lucide-react";
import { UiIcon } from "@/components/ui/ui-icon";
import { t, type Locale } from "@/lib/i18n";

export function GpsHelp({ locale }: { locale: Locale }) {
  return (
    <details className="group w-full rounded-lg border border-foreground/15 text-left">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-4 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 [&::-webkit-details-marker]:hidden">
        {t(locale, "drive.gps.help")}
        <UiIcon icon={ChevronDown} className="text-muted-foreground group-open:rotate-180" />
      </summary>
      <ol className="list-decimal space-y-3 px-4 ps-9 pb-4 text-sm leading-relaxed text-muted-foreground">
        <li>{t(locale, "drive.gps.openBrowser")}</li>
        <li>
          <strong className="font-medium text-foreground">iPhone (Safari):</strong>{" "}
          {t(locale, "drive.gps.iphone")}
        </li>
        <li>
          <strong className="font-medium text-foreground">Android (Chrome):</strong>{" "}
          {t(locale, "drive.gps.android")}
        </li>
        <li>{t(locale, "drive.gps.retryOutdoors")}</li>
      </ol>
    </details>
  );
}
