import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";

import { ElcamosoMark } from "@/components/ElcamosoLogo";
import {
  clearStoredRelayCred,
  PhonePairSession,
  readStoredRelayCred,
  writeStoredRelayCred,
} from "@/components/PhonePairSession";
import { joinDrivePairByCode } from "@/lib/drive-relay/realtime-pairing";
import {
  formatRealtimePairingCode,
  isRealtimePairingCode,
  normalizeRealtimePairingCode,
  REALTIME_CODE_LENGTH,
} from "@/lib/drive-relay/realtime-link";
import { createSeoHeadFromPath } from "@/lib/seo";

export const Route = createFileRoute("/pair")({
  component: PairManualScreen,
  head: () => createSeoHeadFromPath("/pair"),
});

function PairManualScreen() {
  const [pairingInput, setPairingInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [cred, setCred] = useState(() => readStoredRelayCred());
  const active = useRef(true);
  const pending = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  const canJoin = isRealtimePairingCode(normalizeRealtimePairingCode(pairingInput));

  const submit = async () => {
    if (!canJoin || pending.current || !active.current) return;
    pending.current = true;
    setJoining(true);
    setError(null);
    try {
      const result = await joinDrivePairByCode(pairingInput);
      if (!active.current) return;
      if (!result.ok) {
        setError(
          result.reason === "offline"
            ? "No car response yet. Check both connections and retry while parked."
            : "Code expired or already used. Create a new code on the car.",
        );
        return;
      }
      const next = {
        sessionId: result.sessionId,
        joinSecret: result.joinSecret,
        expiresAt: result.expiresAt,
      };
      writeStoredRelayCred(next);
      setCred(next);
    } catch {
      if (active.current) setError("Could not pair. Try again in a moment.");
    } finally {
      pending.current = false;
      if (active.current) setJoining(false);
    }
  };

  if (cred) {
    return (
      <PhonePairSession
        sessionId={cred.sessionId}
        joinSecret={cred.joinSecret}
        onDisconnect={() => {
          clearStoredRelayCred();
          setCred(null);
        }}
      />
    );
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col px-6 py-10">
      <div className="mb-8 flex items-center justify-between">
        <ElcamosoMark className="h-8 w-auto" />
        <Link to="/drive" className="text-[10px] tracking-[0.24em] text-muted-foreground uppercase">
          Drive
        </Link>
      </div>
      <div className="flex flex-1 flex-col gap-8">
        <div>
          <h1 className="text-2xl font-light">Connect this phone</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Enter the 12-character code shown on the car. Scan the QR if possible. This phone sends
            motion only - sound plays in the car.
          </p>
        </div>
        <div className="space-y-4">
          <label className="block">
            <span className="text-[10px] tracking-[0.28em] text-muted-foreground uppercase">
              Code
            </span>
            <input
              inputMode="text"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={14}
              value={pairingInput}
              onChange={(e) => {
                const code = e.target.value
                  .replace(/[^a-f0-9]/gi, "")
                  .slice(0, REALTIME_CODE_LENGTH);
                setPairingInput(formatRealtimePairingCode(code));
              }}
              className="mt-2 w-full border-b border-border bg-transparent py-3 text-center font-mono text-xl tracking-wider sm:text-2xl outline-none"
              placeholder="0000 0000 0000"
            />
          </label>
          {error ? <p className="text-xs text-muted-foreground">{error}</p> : null}
          <button
            type="button"
            disabled={!canJoin || joining}
            onClick={() => void submit()}
            className="h-12 w-full rounded-full bg-primary text-[11px] tracking-[0.22em] text-primary-foreground uppercase disabled:opacity-40"
          >
            {joining ? "Connecting…" : "Connect"}
          </button>
        </div>
      </div>
    </main>
  );
}
