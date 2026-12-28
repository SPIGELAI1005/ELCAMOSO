/** Coalesce callers and cache only a successfully configured client. A late
 * response after the deadline cannot replace a subsequent successful attempt. */
export function createRetryingClient<T>(
  load: (signal: AbortSignal) => Promise<T | null>,
  timeoutMs = 8000,
) {
  let cached: T | null = null;
  let pending: Promise<T | null> | null = null;
  return (): Promise<T | null> => {
    if (cached !== null) return Promise.resolve(cached);
    if (pending) return pending;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<null>((resolve) => {
      timer = setTimeout(() => {
        controller.abort();
        resolve(null);
      }, timeoutMs);
    });
    const attempt: Promise<T | null> = Promise.race([
      Promise.resolve()
        .then(() => load(controller.signal))
        .catch(() => null),
      timeout,
    ])
      .then((value) => {
        if (!controller.signal.aborted && value !== null) cached = value;
        return controller.signal.aborted ? null : value;
      })
      .finally(() => {
        if (timer !== undefined) clearTimeout(timer);
        if (pending === attempt) pending = null;
      });
    pending = attempt;
    return attempt;
  };
}
