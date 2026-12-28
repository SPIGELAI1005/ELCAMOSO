import { describe, expect, it, vi } from "vitest";
import { createRetryingClient } from "./retry-client";

describe("retryable realtime client", () => {
  it("shares an in-flight attempt, retries failures and caches only success", async () => {
    const load = vi.fn(async () => ({ id: 1 })).mockRejectedValueOnce(new Error("offline"));
    const get = createRetryingClient(load);
    const first = get();
    expect(get()).toBe(first);
    expect(await first).toBeNull();
    expect(await get()).toEqual({ id: 1 });
    expect(await get()).toEqual({ id: 1 });
    expect(load).toHaveBeenCalledTimes(2);
  });
  it("bounds and discards a late attempt without poisoning recovery", async () => {
    vi.useFakeTimers();
    try {
      let resolveLate!: (value: string) => void;
      const load = vi
        .fn(async () => "new")
        .mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              resolveLate = resolve;
            }),
        );
      const get = createRetryingClient(load, 100);
      const old = get();
      await vi.advanceTimersByTimeAsync(100);
      expect(await old).toBeNull();
      expect(await get()).toBe("new");
      resolveLate("old");
      expect(await get()).toBe("new");
    } finally {
      vi.useRealTimers();
    }
  });
});
