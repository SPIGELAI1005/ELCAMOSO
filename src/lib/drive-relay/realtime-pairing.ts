import type { RealtimeChannel } from "@supabase/supabase-js";

import { getRealtimeClient } from "@/lib/phone-sync/channel";
import {
  createLobbyHost,
  DRIVE_CLAIM_PREFIX,
  DRIVE_CODE_PREFIX,
  isSafeKey,
  isRealtimePairingCode,
  normalizeRealtimePairingCode,
  DRIVE_LINK_TTL_MS,
  LOBBY_REPLY_TIMEOUT_MS,
  randomKey,
  type LobbyReply,
} from "./realtime-link";

type LobbyKind = "claim" | "code";

function lobbyName(kind: LobbyKind, key: string) {
  return (kind === "claim" ? DRIVE_CLAIM_PREFIX : DRIVE_CODE_PREFIX) + key;
}

const validLobbyKey = (kind: LobbyKind, key: string) =>
  kind === "code" ? isRealtimePairingCode(key) : key.length >= 24 && isSafeKey(key);

function validReply(reply: unknown, op: "peek" | "claim"): reply is LobbyReply {
  if (!reply || typeof reply !== "object") return false;
  const p = reply as Record<string, unknown>;
  if (p["ok"] === false) return p["reason"] === "expired" || p["reason"] === "used";
  if (p["ok"] !== true) return false;
  if (op === "peek")
    return (
      p["peek"] === true && typeof p["expired"] === "boolean" && typeof p["used"] === "boolean"
    );
  return (
    p["peek"] === undefined &&
    typeof p["sessionId"] === "string" &&
    isSafeKey(p["sessionId"]) &&
    typeof p["joinSecret"] === "string" &&
    /^[a-f0-9]{32}$/.test(p["joinSecret"]) &&
    typeof p["expiresAt"] === "number" &&
    Number.isFinite(p["expiresAt"]) &&
    p["expiresAt"] > Date.now() &&
    p["expiresAt"] <= Date.now() + DRIVE_LINK_TTL_MS + 60000
  );
}

/** Car side: show the QR/code only after both subscriptions are ready. */
export async function hostDrivePairingLobby(input: {
  sessionId: string;
  channelKey: string;
  claimToken: string;
  pairingCode: string;
  claimExpiresAt: number;
}): Promise<() => void> {
  if (!validLobbyKey("claim", input.claimToken) || !validLobbyKey("code", input.pairingCode))
    throw new Error("Invalid pairing capability");
  const client = await getRealtimeClient();
  if (!client) throw new Error("Realtime unavailable");
  const host = createLobbyHost(input);
  const channels: RealtimeChannel[] = [];
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    for (const ch of channels) void client.removeChannel(ch).catch(() => {});
  };
  const open = (kind: LobbyKind, key: string) =>
    new Promise<void>((resolve, reject) => {
      const ch = client.channel(lobbyName(kind, key), {
        config: { broadcast: { self: false, ack: false } },
      });
      channels.push(ch);
      ch.on("broadcast", { event: "req" }, (msg) => {
        if (stopped) return;
        const p = (msg["payload"] ?? {}) as { nonce?: unknown; op?: unknown };
        if (typeof p.nonce !== "string" || !/^[a-f0-9]{24}$/.test(p.nonce)) return;
        if (p.op !== "peek" && p.op !== "claim") return;
        const now = Date.now();
        const reply: LobbyReply =
          p.op === "peek" ? host.peek(now, p.nonce) : host.claim(p.nonce, now);
        void ch
          .send({ type: "broadcast", event: "res", payload: { nonce: p.nonce, reply } })
          .catch(() => {});
      });
      ch.subscribe((status) => {
        if (stopped) return;
        if (status === "SUBSCRIBED") resolve();
        else reject(new Error("Pairing channel unavailable"));
      });
    });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      Promise.all([open("claim", input.claimToken), open("code", input.pairingCode)]),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("Pairing channel timed out")),
          LOBBY_REPLY_TIMEOUT_MS,
        );
      }),
    ]);
    if (Date.now() >= input.claimExpiresAt) throw new Error("Pairing expired");
    return stop;
  } catch (error) {
    stop();
    throw error;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/** Phone side: bounded wait. A timeout is a transport failure, not expiration. */
export async function askDrivePairingLobby(
  kind: LobbyKind,
  key: string,
  op: "peek" | "claim",
  timeoutMs = LOBBY_REPLY_TIMEOUT_MS,
): Promise<LobbyReply | null> {
  if (!validLobbyKey(kind, key)) return null;
  const client = await getRealtimeClient();
  if (!client) return null;
  const nonce = readOrCreateNonce();
  return new Promise((resolve) => {
    let done = false;
    let resend: ReturnType<typeof setInterval> | undefined;
    const ch = client.channel(lobbyName(kind, key), {
      config: { broadcast: { self: false, ack: false } },
    });
    const finish = (r: LobbyReply | null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (resend !== undefined) clearInterval(resend);
      void client.removeChannel(ch).catch(() => {});
      resolve(r);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    try {
      ch.on("broadcast", { event: "res" }, (msg) => {
        const p = (msg["payload"] ?? {}) as { nonce?: unknown; reply?: unknown };
        if (p.nonce === nonce && validReply(p.reply, op)) finish(p.reply);
      });
      ch.subscribe((status) => {
        if (done) return;
        if (status !== "SUBSCRIBED") {
          if (resend !== undefined) clearInterval(resend);
          resend = undefined;
          return;
        }
        if (resend !== undefined) return;
        const send = () => {
          if (!done)
            void ch
              .send({ type: "broadcast", event: "req", payload: { nonce, op } })
              .catch(() => {});
        };
        // Install interval before sending so a synchronous reply can clean it up.
        resend = setInterval(send, 1200);
        send();
      });
    } catch {
      finish(null);
    }
  });
}

/** One nonce per phone tab, so a retried claim gets the same grant back. */
function readOrCreateNonce(): string {
  const k = "elcamoso.drive.pair-nonce";
  try {
    const v = sessionStorage.getItem(k);
    if (v && /^[a-f0-9]{24}$/.test(v)) return v;
    const n = randomKey(12);
    sessionStorage.setItem(k, n);
    return n;
  } catch {
    return randomKey(12);
  }
}

export type DrivePairJoinResult =
  | { ok: true; sessionId: string; joinSecret: string; expiresAt: number }
  | { ok: false; reason: "expired" | "used" | "offline" };

function toJoin(r: LobbyReply | null): DrivePairJoinResult {
  if (!r) return { ok: false, reason: "offline" };
  if (!r.ok) return { ok: false, reason: r.reason };
  if ("peek" in r) return { ok: false, reason: "offline" };
  return r;
}

export async function claimDrivePairToken(claimToken: string): Promise<DrivePairJoinResult> {
  return toJoin(await askDrivePairingLobby("claim", claimToken, "claim"));
}

export async function joinDrivePairByCode(code: string): Promise<DrivePairJoinResult> {
  return toJoin(await askDrivePairingLobby("code", normalizeRealtimePairingCode(code), "claim"));
}

export async function peekDrivePairToken(
  claimToken: string,
): Promise<{ ok: false } | { ok: true; expired: boolean; used: boolean }> {
  const r = await askDrivePairingLobby("claim", claimToken, "peek", 6_000);
  if (!r || !r.ok || !("peek" in r)) return { ok: false };
  return { ok: true, expired: r.expired, used: r.used };
}
