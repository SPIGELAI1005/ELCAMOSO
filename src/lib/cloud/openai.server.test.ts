import { describe, expect, it, vi } from "vitest";
import { requestCloudAi, extractStructuredOutput } from "@/lib/cloud/openai.server";

const req = {
  name: "test",
  instructions: "Return JSON",
  input: "sound",
  schema: { type: "object" },
};
const env = { OPENAI_API_KEY: "test-key" };
const success = {
  status: "completed",
  output: [
    {
      type: "message",
      role: "assistant",
      content: [{ type: "output_text", text: '{"mood":"calm"}' }],
    },
  ],
};
const successResponse = () => new Response(JSON.stringify(success), { status: 200 });

describe("bounded Responses API transport", () => {
  it("uses supported Responses model and structured output, no storage or tools", async () => {
    const fetch = vi.fn(async () => successResponse());
    const reserve = vi.fn(async () => true);
    expect(
      await requestCloudAi(true, req, { env, fetch: fetch as typeof globalThis.fetch, reserve }),
    ).toEqual({ mood: "calm" });
    expect(reserve).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledOnce();
    const call = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(call[0]).toBe("https://api.openai.com/v1/responses");
    const body = JSON.parse(String(call[1].body));
    expect(body).toMatchObject({
      model: "gpt-6-luna",
      store: false,
      max_output_tokens: 512,
      text: { format: { type: "json_schema", name: "test", strict: true, schema: req.schema } },
    });
    expect(body).not.toHaveProperty("temperature");
    expect(body).not.toHaveProperty("tools");
    expect(call[1].signal).toBeInstanceOf(AbortSignal);
  });

  it("uses a configured supported model override", async () => {
    const fetch = vi.fn(async () => successResponse());
    await requestCloudAi(true, req, {
      env: { ...env, ELCAMOSO_AI_MODEL: "gpt-6.2-luna" },
      fetch: fetch as typeof globalThis.fetch,
      reserve: async () => true,
    });
    const call = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(call[1].body)).model).toBe("gpt-6.2-luna");
  });

  it("never fetches without explicit consent, quota, key or non-retired model", async () => {
    const fetch = vi.fn(async () => successResponse());
    const reserve = vi.fn(async () => false);
    const deps = { env, reserve, fetch: fetch as typeof globalThis.fetch };
    expect(await requestCloudAi(false, req, deps)).toBeNull();
    expect(reserve).not.toHaveBeenCalled();
    expect(await requestCloudAi(true, req, deps)).toBeNull();
    expect(await requestCloudAi(true, req, { ...deps, env: {} })).toBeNull();
    expect(
      await requestCloudAi(true, req, {
        ...deps,
        env: { ...env, ELCAMOSO_AI_MODEL: "gpt-4o-mini" },
      }),
    ).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("caps provider waiting time including quota reservation; no late request", async () => {
    const fetch = vi.fn(async () => successResponse());
    let release!: (allowed: boolean) => void;
    const reserve = () =>
      new Promise<boolean>((resolve) => {
        release = resolve;
      });
    expect(
      await requestCloudAi(true, req, {
        env,
        reserve,
        fetch: fetch as typeof globalThis.fetch,
        timeoutMs: 10,
      }),
    ).toBeNull();
    release(true);
    await Promise.resolve();
    expect(fetch).not.toHaveBeenCalled();
    const slowFetch = vi.fn(
      async (_url: string, opts: RequestInit) =>
        new Promise<Response>((_, reject) => {
          opts.signal?.addEventListener("abort", () => reject(new Error("aborted")));
        }),
    );
    expect(
      await requestCloudAi(true, req, {
        env,
        reserve: async () => true,
        fetch: slowFetch as typeof globalThis.fetch,
        timeoutMs: 10,
      }),
    ).toBeNull();
    expect(slowFetch).toHaveBeenCalledOnce();
  });

  it("rejects refusals, incomplete output, oversized payload, parse failures and HTTP errors", async () => {
    expect(extractStructuredOutput({ ...success, status: "incomplete" })).toBeNull();
    expect(
      extractStructuredOutput({
        ...success,
        output: [
          { type: "message", role: "assistant", content: [{ type: "refusal", refusal: "no" }] },
        ],
      }),
    ).toBeNull();
    for (const res of [
      new Response("bad json"),
      new Response("x".repeat(33000)),
      new Response(JSON.stringify(success), { status: 429 }),
    ]) {
      const fetch = vi.fn(async () => res);
      expect(
        await requestCloudAi(true, req, {
          env,
          reserve: async () => true,
          fetch: fetch as typeof globalThis.fetch,
        }),
      ).toBeNull();
      expect(fetch).toHaveBeenCalledOnce();
    }
  });
});
