import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const channels: FakeChannel[] = [];
class FakeChannel {
  status?: (status: string) => void;
  receive?: (msg: { payload: unknown }) => void;
  sent: Array<{ event: string; payload: unknown }> = [];
  closed = false;
  constructor(public name: string) {}
  on(_: string, filter: { event: string }, callback: (msg: { payload: unknown }) => void) {
    this.receive = (msg) => {
      if ((msg.payload as { event?: string })?.event === filter.event)
        callback({ payload: (msg.payload as { body: unknown }).body });
    };
    return this;
  }
  subscribe(callback: (status: string) => void) {
    this.status = callback;
    return this;
  }
  async send(message: { event: string; payload: unknown }) {
    this.sent.push(message);
    for (const other of channels)
      if (other !== this && !other.closed && other.name === this.name)
        other.receive?.({ payload: { event: message.event, body: message.payload } });
    return "ok";
  }
}
vi.mock("@/lib/phone-sync/channel", () => ({
  getRealtimeClient: async () => ({
    channel(name: string) {
      const ch = new FakeChannel(name);
      channels.push(ch);
      return ch;
    },
    async removeChannel(ch: FakeChannel) {
      ch.closed = true;
      return "ok";
    },
  }),
}));

import { askDrivePairingLobby, hostDrivePairingLobby } from "./realtime-pairing";
const input = () => ({
  sessionId: "test-session",
  channelKey: "a".repeat(32),
  claimToken: "c".repeat(32),
  pairingCode: "1234abcd5678",
  claimExpiresAt: Date.now() + 180000,
});
const tick = () => Promise.resolve();
beforeEach(() => {
  vi.useFakeTimers();
  channels.length = 0;
  let nonce = "";
  vi.stubGlobal("sessionStorage", {
    getItem: () => nonce,
    setItem: (_: string, value: string) => {
      nonce = value;
    },
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("realtime pairing two-peer lifecycle", () => {
  it("does not advertise a lobby until both channels subscribe, then accepts the typed capability", async () => {
    const data = input();
    let ready = false;
    const hosting = hostDrivePairingLobby(data).then((stop) => {
      ready = true;
      return stop;
    });
    await tick();
    expect(channels).toHaveLength(2);
    channels[0]!.status?.("SUBSCRIBED");
    await tick();
    expect(ready).toBe(false);
    channels[1]!.status?.("SUBSCRIBED");
    const stop = await hosting;
    const joining = askDrivePairingLobby("code", data.pairingCode, "claim");
    await tick();
    const phone = channels[2]!;
    phone.status?.("SUBSCRIBED");
    expect(await joining).toMatchObject({
      ok: true,
      sessionId: data.sessionId,
      joinSecret: data.channelKey,
    });
    expect(phone.closed).toBe(true);
    phone.status?.("SUBSCRIBED");
    await vi.advanceTimersByTimeAsync(5000);
    expect(phone.sent).toHaveLength(1);
    stop();
    expect(channels.every((ch) => ch.closed)).toBe(true);
  });

  it("rejects six-digit manual capabilities without opening a channel", async () => {
    expect(await askDrivePairingLobby("code", "123456", "claim")).toBeNull();
    expect(channels).toHaveLength(0);
  });

  it("cleans up unsuccessful host subscriptions", async () => {
    const pending = hostDrivePairingLobby(input());
    const rejected = expect(pending).rejects.toThrow("timed out");
    await tick();
    channels[0]!.status?.("SUBSCRIBED");
    await vi.advanceTimersByTimeAsync(7000);
    await rejected;
    expect(channels.every((ch) => ch.closed)).toBe(true);
  });

  it("ignores malformed replies and repeated subscribe events, then cleans up on timeout", async () => {
    const pending = askDrivePairingLobby("claim", input().claimToken, "claim", 3000);
    await tick();
    const phone = channels[0]!;
    phone.status?.("SUBSCRIBED");
    phone.status?.("SUBSCRIBED");
    const nonce = (phone.sent[0]!.payload as { nonce: string }).nonce;
    phone.receive?.({
      payload: { event: "res", body: { nonce, reply: { ok: true, sessionId: "wrong" } } },
    });
    await vi.advanceTimersByTimeAsync(3000);
    expect(await pending).toBeNull();
    expect(phone.sent).toHaveLength(3);
    phone.status?.("SUBSCRIBED");
    await vi.advanceTimersByTimeAsync(3000);
    expect(phone.sent).toHaveLength(3);
    expect(phone.closed).toBe(true);
  });
});
