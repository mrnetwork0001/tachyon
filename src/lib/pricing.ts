// Estimated cost of a race from Fireworks list prices (USD per 1M tokens, fetched 2026-12-19 from
// fireworks.ai/pricing). These are estimates for display only: real invoices depend on tier,
// caching, and promotions. Override any model with env FIREWORKS_PRICE_<LANE> if needed.
//
// Client-safe: no Node imports.

export interface ModelPrice {
  /** USD per 1M input (prompt) tokens, uncached. */
  inputPerM: number;
  /** USD per 1M cached input tokens. */
  cachedInputPerM: number;
  /** USD per 1M output (completion) tokens. */
  outputPerM: number;
}

const DEEPSEEK_1214_ULTRAFAST: ModelPrice = { inputPerM: 0.375, cachedInputPerM: 0.0075, outputPerM: 1.5 };
const DEEPSEEK_1017_ULTRAFAST: ModelPrice = { inputPerM: 1.2, cachedInputPerM: 0.024, outputPerM: 4.8 };
const KIMI_K3P1_ULTRAFAST: ModelPrice = { inputPerM: 5.0, cachedInputPerM: 0.5, outputPerM: 25.0 };
const GLM_5P3_FLASH: ModelPrice = { inputPerM: 0.15, cachedInputPerM: 0.03, outputPerM: 0.5 };

/** List price for a Fireworks model id, matched by family. Null when unknown (no estimate). */
export function modelPrice(model: string): ModelPrice | null {
  const id = (model.split("/").pop() ?? model).toLowerCase();
  if (id.includes("deepseek-v4p1-flash-1214") && id.includes("ultrafast")) return DEEPSEEK_1214_ULTRAFAST;
  if (id.includes("deepseek-v4p1-flash-1017") && id.includes("ultrafast")) return DEEPSEEK_1017_ULTRAFAST;
  if (id.includes("kimi-k3p1-pro") && id.includes("ultrafast")) return KIMI_K3P1_ULTRAFAST;
  if (id.startsWith("glm-5p3-fast") || id.startsWith("glm-5p3-flash")) return GLM_5P3_FLASH;
  if (id.includes("deepseek-v4p1-flash")) return DEEPSEEK_1214_ULTRAFAST;
  if (id.includes("kimi-k3p1-pro")) return KIMI_K3P1_ULTRAFAST;
  return null;
}

/**
 * One frontier-model run with the same token counts, for comparison. Defaults to Claude Opus
 * list pricing ($15 in / $75 out per 1M). Override with FRONTIER_INPUT_PER_M / FRONTIER_OUTPUT_PER_M.
 */
export const FRONTIER_PRICE: ModelPrice = { inputPerM: 15, cachedInputPerM: 1.5, outputPerM: 75 };

export interface TokenUsage {
  promptTokens: number;
  cachedTokens?: number;
  completionTokens: number;
}

/** USD cost of one generation at the given price. */
export function costUsd(price: ModelPrice, usage: TokenUsage): number {
  const cached = Math.min(usage.cachedTokens ?? 0, usage.promptTokens);
  const uncached = Math.max(0, usage.promptTokens - cached);
  return (
    (uncached * price.inputPerM + cached * price.cachedInputPerM + usage.completionTokens * price.outputPerM) / 1_000_000
  );
}

/** Estimated USD cost for a model's tokens; null when the model's price is unknown. */
export function modelCostUsd(model: string, usage: TokenUsage): number | null {
  const price = modelPrice(model);
  return price ? costUsd(price, usage) : null;
}

/** Estimated USD cost of the same tokens on one frontier model run. */
export function frontierCostUsd(usage: TokenUsage, price: ModelPrice = FRONTIER_PRICE): number {
  return costUsd(price, usage);
}

/** Format a small USD amount: "$0.0042", "$0.31". */
export function fmtUsd(usd: number | null | undefined): string {
  if (usd === null || usd === undefined || !Number.isFinite(usd)) return "—";
  if (usd === 0) return "$0";
  if (usd < 0.01) return `$${usd.toFixed(4)}`;
  return `$${usd.toFixed(2)}`;
}
