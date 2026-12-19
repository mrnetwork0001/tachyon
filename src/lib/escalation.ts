// Tier 2 escalation: when all 5 fast lanes fail, a closed frontier model gets every failed
// attempt + its real sandbox trace and synthesizes a deeper fix.
//
// Provider order: Anthropic (ANTHROPIC_API_KEY) → OpenAI (OPENAI_API_KEY) → a stronger Fireworks
// reasoning model (clearly labelled as a fallback, not a closed model).

import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import {
  TokenMeter,
  getFireworksConfig,
  readApiKey,
  streamFireworks,
  streamOpenAICompatible,
  type StreamResult,
  type TextStreamer,
} from "./fireworks";
import type { EscalationModelInfo } from "./types";

export const DEFAULT_CLAUDE_ESCALATION_MODEL = "claude-opus-5-5";
export const DEFAULT_OPENAI_ESCALATION_MODEL = "gpt-4.1";

export interface ResolvedEscalation {
  info: EscalationModelInfo;
  streamer: TextStreamer;
}

/** Claude models that take adaptive thinking + output_config.effort (4.6 and later). */
function isModernClaude(model: string): boolean {
  return /^claude-(fable|mythos|opus-5|opus-4-[678]|sonnet-5|sonnet-4-6|haiku-5)/.test(model);
}

/** Models where server-side refusal fallbacks (`fallbacks: "default"`) apply. */
function supportsServerFallback(model: string): boolean {
  return /^claude-(fable-5-[12]|mythos-5-[12]|opus-5(-5)?|sonnet-5-5)$/.test(model);
}

function streamAnthropic(apiKey: string): TextStreamer {
  const client = new Anthropic({ apiKey, maxRetries: 1, timeout: 180_000 });
  return async (req, onProgress): Promise<StreamResult> => {
    const meter = new TokenMeter();
    const modern = isModernClaude(req.model);
    const stream = client.beta.messages.stream(
      {
        model: req.model,
        max_tokens: req.maxTokens,
        system: req.system,
        messages: [{ role: "user", content: req.user }],
        // Thinking is always on for current Claude models; "summarized" streams readable
        // reasoning so the UI shows progress instead of a long silent pause.
        ...(modern
          ? { thinking: { type: "adaptive" as const, display: "summarized" as const }, output_config: { effort: "high" as const } }
          : {}),
        ...(supportsServerFallback(req.model)
          ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
          : {}),
      },
      { signal: req.signal },
    );

    let text = "";
    for await (const event of stream) {
      if (event.type !== "content_block_delta") continue;
      if (event.delta.type === "text_delta" && event.delta.text) {
        text += event.delta.text;
        meter.tick();
        onProgress({ chunk: event.delta.text, reasoning: false, ...snap(meter) });
      } else if (event.delta.type === "thinking_delta" && event.delta.thinking) {
        meter.tick();
        onProgress({ chunk: event.delta.thinking, reasoning: true, ...snap(meter) });
      }
    }
    const final = await stream.finalMessage();
    if (final.stop_reason === "refusal") {
      throw new Error("Escalation model declined the request (stop_reason: refusal)");
    }
    meter.setExact(final.usage.output_tokens);
    return {
      text,
      totalTokens: meter.tokens,
      exactTokens: true,
      tokPerSec: meter.tokPerSec,
      elapsedMs: meter.finalElapsedMs,
      ttftMs: meter.ttftMs,
      promptTokens: final.usage.input_tokens,
      cachedTokens: final.usage.cache_read_input_tokens ?? 0,
    };
  };
}

function snap(meter: TokenMeter) {
  return { totalTokens: meter.tokens, tokPerSec: meter.tokPerSec, elapsedMs: meter.elapsedMs };
}

/** Which escalation provider is active, without constructing any client. */
export function describeEscalation(): EscalationModelInfo | null {
  if (readApiKey(process.env.ANTHROPIC_API_KEY)) {
    const model = process.env.CLOSED_ESCALATION_MODEL?.trim() || DEFAULT_CLAUDE_ESCALATION_MODEL;
    return { provider: "anthropic", model, label: `Claude · ${model}` };
  }
  if (readApiKey(process.env.OPENAI_API_KEY)) {
    const model = process.env.OPENAI_ESCALATION_MODEL?.trim() || DEFAULT_OPENAI_ESCALATION_MODEL;
    return { provider: "openai", model, label: `OpenAI · ${model}` };
  }
  const fw = getFireworksConfig();
  if (fw.configured) {
    return {
      provider: "fireworks-fallback",
      model: fw.escalationModel,
      label: `Fireworks fallback · ${fw.escalationModel.split("/").pop()} (no closed key)`,
    };
  }
  return null;
}

export function resolveEscalation(): ResolvedEscalation | null {
  const info = describeEscalation();
  if (!info) return null;
  switch (info.provider) {
    case "anthropic":
      return { info, streamer: streamAnthropic(readApiKey(process.env.ANTHROPIC_API_KEY)!) };
    case "openai": {
      const client = new OpenAI({ apiKey: readApiKey(process.env.OPENAI_API_KEY)!, maxRetries: 1, timeout: 180_000 });
      return {
        info,
        // Newer OpenAI models reject max_tokens and custom temperature: use max_completion_tokens, omit temperature.
        streamer: (req, onProgress) =>
          streamOpenAICompatible(client, { ...req, temperature: undefined }, onProgress, { useMaxCompletionTokens: true }),
      };
    }
    case "fireworks-fallback":
      return { info, streamer: streamFireworks };
  }
}
