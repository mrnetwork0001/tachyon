// Fireworks AI streaming client (OpenAI-compatible API) + real tok/s telemetry.
//
// Token counting: while streaming, each content/reasoning delta counts as one token (Fireworks
// streams ~1 token per chunk). When the stream ends, the provider's exact `usage.completion_tokens`
// replaces the running count. tok/s is decode speed: tokens / seconds since the first token.

import OpenAI from "openai";

export const DEFAULT_FIREWORKS_BASE_URL = "https://api.fireworks.ai/inference/v1";
export const DEFAULT_FAST_MODEL = "accounts/fireworks/routers/deepseek-v4p1-flash-1214-ultrafast";
export const DEFAULT_FIREWORKS_ESCALATION_MODEL = "accounts/fireworks/routers/kimi-k3p1-pro-ultrafast";

// ─── Shared streaming contract (Fireworks + escalation providers) ───────────

export interface StreamRequest {
  model: string;
  system: string;
  user: string;
  temperature?: number;
  maxTokens: number;
  /** Reasoning budget for thinking models (sent as reasoning_effort). Omitted when unset. */
  reasoningEffort?: "none" | "low" | "medium" | "high";
  signal?: AbortSignal;
}

export interface StreamProgress {
  chunk: string;
  /** True when the chunk is model reasoning (not part of the answer text). */
  reasoning: boolean;
  totalTokens: number;
  tokPerSec: number;
  elapsedMs: number;
}

export interface StreamResult {
  /** Answer text only (reasoning excluded). */
  text: string;
  totalTokens: number;
  /** True if totalTokens came from provider-reported usage rather than the live chunk count. */
  exactTokens: boolean;
  tokPerSec: number;
  /** Request start → last token. */
  elapsedMs: number;
  /** Request start → first token. */
  ttftMs: number | null;
  /** Provider-reported prompt tokens (when available). */
  promptTokens?: number;
  /** Provider-reported cached prompt tokens (when available). */
  cachedTokens?: number;
}

export type TextStreamer = (req: StreamRequest, onProgress: (p: StreamProgress) => void) => Promise<StreamResult>;

/** Tracks live token count and decode speed for one stream. */
export class TokenMeter {
  private readonly startedAt = performance.now();
  private firstTokenAt: number | null = null;
  private lastTokenAt: number | null = null;
  tokens = 0;

  tick(count = 1): void {
    const now = performance.now();
    if (this.firstTokenAt === null) this.firstTokenAt = now;
    this.lastTokenAt = now;
    this.tokens += count;
  }

  setExact(tokens: number): void {
    this.tokens = tokens;
  }

  get elapsedMs(): number {
    return Math.round(performance.now() - this.startedAt);
  }

  get ttftMs(): number | null {
    return this.firstTokenAt === null ? null : Math.round(this.firstTokenAt - this.startedAt);
  }

  get finalElapsedMs(): number {
    return Math.round((this.lastTokenAt ?? performance.now()) - this.startedAt);
  }

  /** Decode speed. Needs ≥50ms of decoding to avoid absurd early spikes. */
  get tokPerSec(): number {
    if (this.firstTokenAt === null) return 0;
    const end = this.lastTokenAt ?? performance.now();
    const seconds = Math.max(end - this.firstTokenAt, 50) / 1000;
    return Math.round(this.tokens / seconds);
  }
}

// ─── Config ─────────────────────────────────────────────────────────────────

export interface FireworksConfig {
  configured: boolean;
  apiKey: string | null;
  baseURL: string;
  fastModel: string;
  escalationModel: string;
}

export function readApiKey(value: string | undefined): string | null {
  const v = value?.trim();
  if (!v || /^your_.*_here$/i.test(v)) return null; // treat .env.example placeholders as missing
  return v;
}

export function getFireworksConfig(): FireworksConfig {
  const apiKey = readApiKey(process.env.FIREWORKS_API_KEY);
  return {
    configured: apiKey !== null,
    apiKey,
    baseURL: process.env.FIREWORKS_BASE_URL?.trim() || DEFAULT_FIREWORKS_BASE_URL,
    fastModel: process.env.FIREWORKS_FAST_MODEL?.trim() || DEFAULT_FAST_MODEL,
    escalationModel: process.env.FIREWORKS_ESCALATION_MODEL?.trim() || DEFAULT_FIREWORKS_ESCALATION_MODEL,
  };
}


let cachedClient: { key: string; baseURL: string; client: OpenAI } | null = null;

function fireworksClient(config: FireworksConfig): OpenAI {
  if (!config.apiKey) throw new Error("FIREWORKS_API_KEY is not set");
  if (!cachedClient || cachedClient.key !== config.apiKey || cachedClient.baseURL !== config.baseURL) {
    cachedClient = {
      key: config.apiKey,
      baseURL: config.baseURL,
      client: new OpenAI({ apiKey: config.apiKey, baseURL: config.baseURL, maxRetries: 1, timeout: 90_000 }),
    };
  }
  return cachedClient.client;
}

/** Stream a chat completion from any OpenAI-compatible client with live telemetry. */
export async function streamOpenAICompatible(
  client: OpenAI,
  req: StreamRequest,
  onProgress: (p: StreamProgress) => void,
  extra: { useMaxCompletionTokens?: boolean } = {},
): Promise<StreamResult> {
  const meter = new TokenMeter();
  const stream = await client.chat.completions.create(
    {
      model: req.model,
      messages: [
        { role: "system", content: req.system },
        { role: "user", content: req.user },
      ],
      ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
      ...(extra.useMaxCompletionTokens ? { max_completion_tokens: req.maxTokens } : { max_tokens: req.maxTokens }),
      ...(req.reasoningEffort ? { reasoning_effort: req.reasoningEffort } : {}),
      stream: true,
      stream_options: { include_usage: true },
    },
    { signal: req.signal },
  );

  let text = "";
  let exactTokens = false;
  let promptTokens: number | undefined;
  let cachedTokens: number | undefined;
  for await (const chunk of stream) {
    const delta = chunk.choices[0]?.delta as
      | { content?: string | null; reasoning_content?: string | null }
      | undefined;
    const reasoning = delta?.reasoning_content;
    if (reasoning) {
      meter.tick();
      onProgress({ chunk: reasoning, reasoning: true, ...snapshot(meter) });
    }
    const content = delta?.content;
    if (content) {
      text += content;
      meter.tick();
      onProgress({ chunk: content, reasoning: false, ...snapshot(meter) });
    }
    if (chunk.usage?.completion_tokens) {
      meter.setExact(chunk.usage.completion_tokens);
      exactTokens = true;
    }
    if (chunk.usage?.prompt_tokens != null) {
      promptTokens = chunk.usage.prompt_tokens;
      const details = (chunk.usage as { prompt_tokens_details?: { cached_tokens?: number | null } }).prompt_tokens_details;
      cachedTokens = details?.cached_tokens ?? 0;
    }
  }

  return {
    text,
    totalTokens: meter.tokens,
    exactTokens,
    tokPerSec: meter.tokPerSec,
    elapsedMs: meter.finalElapsedMs,
    ttftMs: meter.ttftMs,
    ...(promptTokens !== undefined ? { promptTokens, cachedTokens: cachedTokens ?? 0 } : {}),
  };
}

function snapshot(meter: TokenMeter) {
  return { totalTokens: meter.tokens, tokPerSec: meter.tokPerSec, elapsedMs: meter.elapsedMs };
}

/** Fireworks fast-tier streamer. */
export const streamFireworks: TextStreamer = (req, onProgress) =>
  streamOpenAICompatible(fireworksClient(getFireworksConfig()), req, onProgress);
