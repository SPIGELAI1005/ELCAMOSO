import { useCallback, useEffect, useRef, useState } from "react";
import { getSession } from "@/lib/drive/session";
import { useSessionSelector } from "@/lib/store/session-store";
import type { Locale } from "@/lib/i18n";

const copy = {
  en: {
    title: "Offline preparation",
    detail:
      "While parked and connected, download the core app and recorded sound banks (about 21 MB of recordings plus app files). Some premium or other experiences still need a connection. The full package downloads only when you choose.",
    prepare: "Prepare offline",
    refresh: "Update offline package",
    cancel: "Cancel",
    ready: "Core app and recorded banks prepared on this device.",
    partial: "Offline package not yet complete.",
    unavailable: "Offline preparation is not available in this browser yet.",
    parked: "Park and stop playback or recording first.",
    busy: "Offline preparation is already running.",
    failed: "Some files could not be saved. Reconnect and try again.",
    cancelled: "Download cancelled. Saved sound banks can be reused.",
    progress: "Files saved",
    banks: "Audio files and processor saved",
  },
  de: {
    title: "Offline vorbereiten",
    detail:
      "Lade im Stand bei bestehender Verbindung die App-Grundfunktionen und aufgezeichneten Klangbanken herunter (ca. 21 MB Aufnahmen plus App-Dateien). Manche Premium- oder andere Erlebnisse benötigen weiterhin eine Verbindung. Das gesamte Paket wird nur auf Wunsch heruntergeladen.",
    prepare: "Offline vorbereiten",
    refresh: "Offline-Paket aktualisieren",
    cancel: "Abbrechen",
    ready: "App-Grundfunktionen und aufgezeichnete Klangbanken sind auf diesem Gerät vorbereitet.",
    partial: "Offline-Paket noch nicht vollständig.",
    unavailable: "Offline-Vorbereitung ist in diesem Browser noch nicht verfügbar.",
    parked: "Bitte zuerst parken und Wiedergabe oder Aufnahme beenden.",
    busy: "Offline-Vorbereitung läuft bereits.",
    failed:
      "Einige Dateien konnten nicht gespeichert werden. Stelle die Verbindung wieder her und versuche es erneut.",
    cancelled: "Download abgebrochen. Gespeicherte Klangbanken können wiederverwendet werden.",
    progress: "Dateien gespeichert",
    banks: "Audiodateien und Prozessor gespeichert",
  },
  ro: {
    title: "Pregătire offline",
    detail:
      "Când ești parcat și conectat, descarcă funcțiile de bază ale aplicației și băncile de sunete înregistrate (aprox. 21 MB de înregistrări, plus fișierele aplicației). Unele experiențe premium sau alte funcții necesită în continuare o conexiune. Pachetul complet se descarcă doar la cererea ta.",
    prepare: "Pregătește offline",
    refresh: "Actualizează pachetul offline",
    cancel: "Anulează",
    ready: "Aplicația de bază și băncile înregistrate sunt pregătite pe acest dispozitiv.",
    partial: "Pachetul offline nu este încă complet.",
    unavailable: "Pregătirea offline nu este încă disponibilă în acest browser.",
    parked: "Parchează și oprește redarea sau înregistrarea mai întâi.",
    busy: "Pregătirea offline este deja în curs.",
    failed: "Unele fișiere nu au putut fi salvate. Reconectează-te și încearcă din nou.",
    cancelled: "Descărcare anulată. Băncile salvate pot fi reutilizate.",
    progress: "Fișiere salvate",
    banks: "Fișiere audio și procesor salvate",
  },
} as const;

type Result = { ready: boolean; coreReady: boolean; audioReady: number; audioTotal: number };
type Progress = { completed: number; total: number };
type Notice = "busy" | "failed" | "cancelled" | "parked" | null;
const controller = () => {
  try {
    return typeof navigator !== "undefined" ? navigator.serviceWorker?.controller : null;
  } catch {
    return null;
  }
};
function cancelOfflinePreparation() {
  try {
    controller()?.postMessage({ type: "ELCAMOSO_OFFLINE_CANCEL" });
  } catch {
    /* worker may have changed */
  }
}
function canPrepare() {
  const snap = getSession().snapshot();
  return snap.status === "idle" && !snap.safetyMode && !snap.nativeCapture.active;
}
function getResult(value: unknown): Result | null {
  if (!value || typeof value !== "object") return null;
  const r = value as Partial<Result>;
  return typeof r.ready === "boolean" &&
    typeof r.coreReady === "boolean" &&
    Number.isInteger(r.audioReady) &&
    Number.isInteger(r.audioTotal) &&
    r.audioReady! >= 0 &&
    r.audioTotal! >= r.audioReady! &&
    r.audioTotal! <= 500
    ? {
        ready: r.ready,
        coreReady: r.coreReady,
        audioReady: r.audioReady!,
        audioTotal: r.audioTotal!,
      }
    : null;
}
export function OfflinePreparationPanel({ locale }: { locale: Locale }) {
  const c = copy[locale] ?? copy.en;
  const locked = useSessionSelector((snap) => ({
    locked: snap.status !== "idle" || snap.safetyMode || snap.nativeCapture.active,
  })).locked;
  const [available, setAvailable] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const active = useRef<MessagePort | null>(null);
  const currentJob = useRef(false);
  const timeout = useRef<number | null>(null);
  const closePort = useCallback(() => {
    active.current?.close();
    active.current = null;
    if (timeout.current !== null) window.clearTimeout(timeout.current);
    timeout.current = null;
  }, []);
  const status = useCallback(() => {
    if (currentJob.current) return;
    closePort();
    const sw = controller();
    setAvailable(false);
    if (!sw) return;
    const channel = new MessageChannel();
    active.current = channel.port1;
    channel.port1.onmessage = ({ data }) => {
      const updated = getResult(data);
      setResult(updated);
      setAvailable(data?.type === "status" && !!updated);
      closePort();
    };
    timeout.current = window.setTimeout(closePort, 5000);
    try {
      sw.postMessage({ type: "ELCAMOSO_OFFLINE_STATUS" }, [channel.port2]);
    } catch {
      closePort();
    }
  }, [closePort]);
  useEffect(() => {
    status();
    const sw = navigator.serviceWorker;
    sw?.addEventListener("controllerchange", status);
    window.addEventListener("online", status);
    window.addEventListener("offline", status);
    const hide = () => {
      if (document.hidden && currentJob.current) cancelOfflinePreparation();
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      if (currentJob.current) cancelOfflinePreparation();
      closePort();
      sw?.removeEventListener("controllerchange", status);
      window.removeEventListener("online", status);
      window.removeEventListener("offline", status);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [status, closePort]);
  useEffect(() => {
    if (locked && currentJob.current) cancelOfflinePreparation();
  }, [locked]);
  const start = () => {
    if (!canPrepare()) {
      setNotice("parked");
      return;
    }
    const sw = controller();
    if (!sw || currentJob.current) return;
    closePort();
    const channel = new MessageChannel();
    active.current = channel.port1;
    currentJob.current = true;
    setRunning(true);
    setProgress(null);
    setNotice(null);
    const finish = (message: Notice) => {
      currentJob.current = false;
      setRunning(false);
      setNotice(message);
      closePort();
    };
    channel.port1.onmessage = ({ data }) => {
      if (
        data?.type === "progress" &&
        Number.isInteger(data.completed) &&
        Number.isInteger(data.total)
      ) {
        setProgress({ completed: data.completed, total: data.total });
        return;
      }
      const updated = getResult(data);
      if (updated) setResult(updated);
      if (data?.type === "done") finish(null);
      else if (data?.type === "busy" || data?.type === "cancelled") finish(data.type);
      else finish("failed");
    };
    timeout.current = window.setTimeout(() => {
      cancelOfflinePreparation();
      finish("failed");
      status();
    }, 16 * 60_000);
    try {
      sw.postMessage({ type: "ELCAMOSO_OFFLINE_PREPARE" }, [channel.port2]);
    } catch {
      finish("failed");
    }
  };
  return (
    <section
      data-testid="offline-preparation"
      className="rounded-xl border border-border p-4 space-y-3"
    >
      <h3 className="text-sm font-medium">{c.title}</h3>
      <p className="text-xs text-muted-foreground">{c.detail}</p>
      <p className="text-sm" role="status">
        {!available ? c.unavailable : result?.ready ? c.ready : c.partial}
      </p>
      {result ? (
        <p className="text-xs text-muted-foreground">
          {c.banks}: {result.audioReady}/{result.audioTotal}
        </p>
      ) : null}
      {running && progress ? (
        <div>
          <progress className="w-full" value={progress.completed} max={progress.total} />
          <p className="text-xs text-muted-foreground">
            {c.progress}: {progress.completed}/{progress.total}
          </p>
        </div>
      ) : null}
      {notice ? (
        <p className="text-xs text-muted-foreground" role="status">
          {c[notice]}
        </p>
      ) : null}
      {locked ? <p className="text-xs text-muted-foreground">{c.parked}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!available || locked || running}
          onClick={start}
          className="min-h-11 rounded-full border border-foreground px-4 text-xs disabled:opacity-40"
        >
          {result?.ready ? c.refresh : c.prepare}
        </button>
        {running ? (
          <button
            type="button"
            onClick={cancelOfflinePreparation}
            className="min-h-11 rounded-full border border-border px-4 text-xs"
          >
            {c.cancel}
          </button>
        ) : null}
      </div>
    </section>
  );
}
