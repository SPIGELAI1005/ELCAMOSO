import { useState } from "react";
import { aiCopyFor } from "@/lib/cloud/ai-copy";
import { AI_PROMPT_MAX_CHARS } from "@/lib/cloud/ai-contract";
import { getSession } from "@/lib/drive/session";
import { findSoundFn } from "@/lib/cloud/server-fns";
import { FIND_SOUND_EXAMPLES, findSoundsFromPrompt, type SoundMatch } from "@/lib/sound/find-sound";
import { useSettings } from "@/lib/drive/useSettings";
import { useAccount } from "@/lib/account/AccountProvider";

interface Props {
  className?: string;
  onSelect?: (profileId: string) => void;
}

/**
 * Plain-language “find me a sound” → pick → Listen.
 * Uses on-device matching first; optional cloud refine when available.
 */
export function FindSoundPanel({ className = "", onSelect }: Props) {
  const { settings, update } = useSettings();
  const aiCopy = aiCopyFor(settings.language);
  const { isAdmin } = useAccount();
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [matches, setMatches] = useState<SoundMatch[]>([]);
  const [note, setNote] = useState<string | null>(null);

  const run = async (text: string, cloud = false) => {
    const q = text.trim().slice(0, AI_PROMPT_MAX_CHARS);
    if (!q) return;
    setBusy(true);
    setNote(null);
    try {
      let next = findSoundsFromPrompt(q, 3, isAdmin);
      let source: "ai" | "local" = "local";
      setMatches(next);
      if (cloud) {
        try {
          const remote = await findSoundFn({ data: { prompt: q, allowCloudAi: true } });
          if (remote?.matches?.length) next = remote.matches;
          source = remote.source;
        } catch {
          /* stay on local */
        }
      }
      setMatches(next);
      setNote(
        next.length
          ? source === "ai"
            ? aiCopy.findAi
            : cloud
              ? aiCopy.findFallback
              : aiCopy.findLocal
          : aiCopy.findNone,
      );
    } finally {
      setBusy(false);
    }
  };

  const listen = (match: SoundMatch) => {
    update({ profileId: match.profileId });
    onSelect?.(match.profileId);
    void getSession().listenProfile(match.profileId, 70);
  };

  return (
    <section className={`border border-border p-5 sm:p-6 ${className}`}>
      <h2 className="text-[11px] tracking-[0.28em] text-muted-foreground uppercase">
        Find a sound
      </h2>
      <p className="mt-3 text-sm text-muted-foreground">{aiCopy.findHelp}</p>
      <label htmlFor="find-sound-prompt" className="sr-only">
        Describe the sound you want
      </label>
      <textarea
        id="find-sound-prompt"
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        rows={2}
        maxLength={AI_PROMPT_MAX_CHARS}
        placeholder="e.g. joyful when I accelerate"
        className="mt-5 min-h-16 w-full border border-border bg-transparent p-3 text-sm outline-none focus:border-foreground"
      />
      <div className="mt-3 flex flex-wrap gap-2">
        {FIND_SOUND_EXAMPLES.map((ex) => (
          <button
            key={ex}
            type="button"
            disabled={busy}
            onClick={() => {
              setPrompt(ex);
              void run(ex);
            }}
            className="rounded-full border border-border px-3 py-1.5 text-[10px] tracking-[0.14em] text-muted-foreground uppercase hover:text-foreground"
          >
            {ex}
          </button>
        ))}
      </div>
      <button
        type="button"
        disabled={busy || !prompt.trim()}
        onClick={() => void run(prompt)}
        className="mt-4 h-11 rounded-full border border-foreground bg-foreground px-6 text-[11px] tracking-[0.2em] text-background uppercase disabled:opacity-40"
      >
        {busy ? "Finding…" : "Find"}
      </button>
      <button
        type="button"
        disabled={busy || !prompt.trim()}
        onClick={() => void run(prompt, true)}
        className="mt-4 ml-2 min-h-11 rounded-full border border-border px-5 text-[11px] tracking-[0.16em] uppercase disabled:opacity-40"
      >
        {aiCopy.refine}
      </button>
      {note ? <p className="mt-4 text-xs text-muted-foreground">{note}</p> : null}
      {matches.length > 0 ? (
        <ul className="mt-5 space-y-3">
          {matches.map((m) => (
            <li
              key={m.profileId}
              className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-light">{m.name}</p>
                <p className="mt-1 text-[10px] tracking-[0.16em] text-muted-foreground uppercase">
                  {m.category}
                </p>
                <p className="mt-1.5 text-xs text-muted-foreground">{m.reason}</p>
              </div>
              <button
                type="button"
                onClick={() => listen(m)}
                className="h-10 shrink-0 rounded-full border border-border px-4 text-[10px] tracking-[0.2em] uppercase hover:bg-secondary"
              >
                Listen
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
