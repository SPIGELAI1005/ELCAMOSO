import { createServerFn } from "@tanstack/react-start";

/** Compatibility for older cached clients. Do not retain or log supplied data.
 * The durable opt-in Usage Insights API is the reporting pipeline. */
export const ingestTelemetryFn = createServerFn({ method: "POST" })
  .inputValidator((_data: unknown) => null)
  .handler(async () => ({ accepted: 0 }));
