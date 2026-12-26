import { AI_RESPONSE_MAX_TOKENS } from "@/lib/cloud/ai-contract";
import { reserveConfiguredAiRequest } from "@/lib/cloud/ai-budget.server";

const DEFAULT_MODEL = "gpt-6-luna";
const MAX_RESPONSE_BYTES = 32768;
const MAX_INPUT_BYTES = 8192;
const TIMEOUT_MS = 7000;
type AiRequest = {
  name: string;
  instructions: string;
  input: string;
  schema: Record<string, unknown>;
};

type AiDeps = {
  env: Record<string, string | undefined>;
  reserve: (key: string) => Promise<boolean>;
  fetch: typeof fetch;
  timeoutMs: number;
};

/** REST response extraction: no SDK output_text helper; refusals/incomplete responses fall back. */
export function extractStructuredOutput(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return null;
  const result = raw as { status?: unknown; output?: unknown };
  if (result.status !== "completed" || !Array.isArray(result.output)) return null;
  const texts: string[] = [];
  for (const item of result.output) {
    if (!item || item.type !== "message" || item.role !== "assistant") continue;
    if (!Array.isArray(item.content)) return null;
    for (const part of item.content) {
      if (part?.type === "refusal") return null;
      if (part?.type === "output_text" && typeof part.text === "string") texts.push(part.text);
    }
  }
  if (texts.length !== 1) return null;
  try {
    return JSON.parse(texts[0]!);
  } catch {
    return null;
  }
}

async function readBoundedJson(res: Response): Promise<unknown> {
  if (!res.ok || Number(res.headers.get("content-length")) > MAX_RESPONSE_BYTES || !res.body)
    return null;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let json = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_RESPONSE_BYTES) {
        void reader.cancel().catch(() => undefined);
        return null;
      }
      json += decoder.decode(value, { stream: true });
    }
    return JSON.parse(json + decoder.decode());
  } finally {
    reader.releaseLock();
  }
}

/** One bounded, stateless, optional Responses API request. No tools, retries or prompt logging. */
export async function requestCloudAi(
  approved: boolean,
  request: AiRequest,
  deps: Partial<AiDeps> = {},
): Promise<unknown> {
  if (!approved) return null;
  const env = deps.env ?? process.env;
  const key = env["OPENAI_API_KEY"]?.trim();
  const model = env["ELCAMOSO_AI_MODEL"]?.trim() || DEFAULT_MODEL;
  if (!key || !/^gpt-[a-zA-Z0-9.-]{1,63}$/.test(model) || /^gpt-4o(?:-|$)/.test(model)) return null;
  const body = JSON.stringify({
    model,
    ...(model === DEFAULT_MODEL ? { reasoning: { effort: "none" } } : {}),
    instructions: request.instructions,
    input: request.input,
    store: false,
    max_output_tokens: AI_RESPONSE_MAX_TOKENS,
    text: {
      format: { type: "json_schema", name: request.name, schema: request.schema, strict: true },
    },
  });
  if (new TextEncoder().encode(body).byteLength > MAX_INPUT_BYTES) return null;
  // Include quota reservation in the deadline. The DB may still complete late and consume a
  // reservation, but no provider request is made after the deadline.
  const controller = new AbortController();
  const maxMs = deps.timeoutMs ?? TIMEOUT_MS;
  let timer: ReturnType<typeof setTimeout>;
  const timedOut = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve(null);
    }, maxMs);
  });
  const task = async () => {
    try {
      if (!(await (deps.reserve ?? reserveConfiguredAiRequest)(key)) || controller.signal.aborted)
        return null;
      const res = await (deps.fetch ?? fetch)("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        body,
        signal: controller.signal,
        redirect: "error",
        cache: "no-store",
      });
      return extractStructuredOutput(await readBoundedJson(res));
    } catch {
      return null;
    }
  };
  try {
    return await Promise.race([task(), timedOut]);
  } finally {
    clearTimeout(timer!);
  }
}
