import { useEffect, useState } from "react";
import {
  CABIN_SETUP_EVENT,
  CABIN_SETUP_IDS,
  canEditCabinSetups,
  readCabinSetups,
  saveCabinSetup,
  type CabinSetup,
  type CabinSetupId,
  type CabinSetups,
} from "@/lib/drive/cabin-setups";
import { readSettings } from "@/lib/drive/settings";
import { getSession } from "@/lib/drive/session";
import { useSessionSelector } from "@/lib/store/session-store";
import type { Locale } from "@/lib/i18n";

const copy = {
  en: {
    title: "My cabin setups",
    description:
      "While parked, save your own master volume and cabin EQ. Nothing changes until you apply a saved setup. Stored only on this device.",
    daily: "Daily Drive",
    weekend: "Weekend Fun",
    night: "Night Cruise",
    empty: "Not saved",
    save: "Save current",
    replace: "Replace with current",
    apply: "Apply",
    remove: "Remove",
    locked: "Park and stop playback or recording to use cabin setups.",
    saved: "Setup saved.",
    applied: "Setup applied.",
    removed: "Setup removed.",
    failed: "Setup unavailable or could not be saved.",
    volume: "Volume",
    eq: "EQ (low / mid / high)",
  },
  de: {
    title: "Meine Klangeinstellungen",
    description:
      "Speichere im Stand deine eigene Lautstärke und den Kabinen-EQ. Erst beim Anwenden ändern sich die Einstellungen. Nur auf diesem Gerät gespeichert.",
    daily: "Alltagsfahrt",
    weekend: "Wochenendspaß",
    night: "Nachtfahrt",
    empty: "Nicht gespeichert",
    save: "Aktuelle speichern",
    replace: "Mit aktuellen ersetzen",
    apply: "Anwenden",
    remove: "Löschen",
    locked: "Parke und beende Wiedergabe oder Aufnahme, um die Klangeinstellungen zu nutzen.",
    saved: "Einstellungen gespeichert.",
    applied: "Einstellungen angewendet.",
    removed: "Einstellungen gelöscht.",
    failed: "Einstellungen nicht verfügbar oder konnten nicht gespeichert werden.",
    volume: "Lautstärke",
    eq: "EQ (Tief / Mitte / Hoch)",
  },
  ro: {
    title: "Setările mele audio pentru habitaclu",
    description:
      "Când ești parcat, salvează volumul general și egalizatorul. Nimic nu se schimbă până când aplici o setare salvată. Stocate doar pe acest dispozitiv.",
    daily: "Condus zilnic",
    weekend: "Distracție în weekend",
    night: "Călătorie de noapte",
    empty: "Nesalvat",
    save: "Salvează setările curente",
    replace: "Înlocuiește cu cele curente",
    apply: "Aplică",
    remove: "Șterge",
    locked: "Parchează și oprește redarea sau înregistrarea pentru a folosi setările.",
    saved: "Setări salvate.",
    applied: "Setări aplicate.",
    removed: "Setări șterse.",
    failed: "Setările nu sunt disponibile sau nu au putut fi salvate.",
    volume: "Volum",
    eq: "EQ (joase / medii / înalte)",
  },
} as const;

export function CabinSetupsPanel({
  locale,
  onApply,
}: {
  locale: Locale;
  onApply: (setup: CabinSetup) => void;
}) {
  const c = copy[locale] ?? copy.en;
  const [setups, setSetups] = useState<CabinSetups>({});
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("");
  const { unlocked } = useSessionSelector((snap) => ({ unlocked: canEditCabinSetups(snap) }));
  useEffect(() => {
    const sync = () => setSetups(readCabinSetups());
    sync();
    setReady(true);
    window.addEventListener(CABIN_SETUP_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CABIN_SETUP_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  function act(id: CabinSetupId, action: "save" | "replace" | "apply" | "remove") {
    // Use authoritative session state at click, not a possibly stale render.
    if (!ready || !canEditCabinSetups(getSession().snapshot())) {
      setMessage(c.locked);
      return;
    }
    const current = readCabinSetups()[id];
    if (action === "apply") {
      if (!current) return setMessage(c.failed);
      onApply(current);
      setMessage(c.applied);
    } else if (action === "remove") {
      setMessage(saveCabinSetup(id, undefined) ? c.removed : c.failed);
    } else {
      if ((action === "replace") !== Boolean(current)) return setMessage(c.failed);
      const { volume, cabinEq } = readSettings();
      setMessage(saveCabinSetup(id, { volume, cabinEq }) ? c.saved : c.failed);
    }
  }

  const button =
    "min-h-11 rounded-full border border-border px-4 py-2 text-xs hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40";
  const disabled = !ready || !unlocked;
  return (
    <section aria-labelledby="cabin-setups-title" data-testid="cabin-setups">
      <h2 id="cabin-setups-title" className="text-base">
        {c.title}
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">{c.description}</p>
      {!unlocked && <p className="mt-4 text-sm text-muted-foreground">{c.locked}</p>}
      <div className="mt-5 space-y-3">
        {CABIN_SETUP_IDS.map((id) => {
          const setup = setups[id];
          return (
            <div
              className="rounded-xl border border-border p-4"
              key={id}
              data-testid={`cabin-setup-${id}`}
            >
              <h3 className="text-sm font-medium">{c[id]}</h3>
              <p className="mt-2 text-xs text-muted-foreground tabular-nums">
                {setup
                  ? `${c.volume} ${Math.round(setup.volume * 100)}% · ${c.eq} ${[setup.cabinEq.low, setup.cabinEq.mid, setup.cabinEq.high].map((v) => v.toFixed(1)).join(" / ")} dB`
                  : c.empty}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {setup && (
                  <button
                    className={button}
                    type="button"
                    disabled={disabled}
                    onClick={() => act(id, "apply")}
                  >
                    {c.apply}
                  </button>
                )}
                <button
                  className={button}
                  type="button"
                  disabled={disabled}
                  onClick={() => act(id, setup ? "replace" : "save")}
                >
                  {setup ? c.replace : c.save}
                </button>
                {setup && (
                  <button
                    className={button}
                    type="button"
                    disabled={disabled}
                    onClick={() => act(id, "remove")}
                  >
                    {c.remove}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <p role="status" className="mt-3 text-xs text-muted-foreground">
        {message}
      </p>
    </section>
  );
}
