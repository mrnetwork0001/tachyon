// Lane definitions: the 5 speculative debugging strategies (SPEC.md §2).
// Client-safe (no Node imports) so the UI can render idle lanes before a race.

import type { LaneId, LaneMeta } from "./types";

export interface LaneSpec {
  id: LaneId;
  name: string;
  strategy: string;
  temperature: number;
  directive: string;
}

export const LANE_SPECS: LaneSpec[] = [
  {
    id: "surgical",
    name: "Surgical",
    strategy: "Minimal 1–5 line fix aimed at the exact failing assertion",
    temperature: 0.2,
    directive:
      "Make the smallest possible change (ideally 1–5 lines) that fixes the exact failing assertions. Do not refactor, rename, or restyle anything else.",
  },
  {
    id: "structural",
    name: "Structural",
    strategy: "Repairs the underlying state / invariant / data-structure flaw",
    temperature: 0.4,
    directive:
      "Identify the broken invariant in the module's state or data structures (what must always be true but isn't) and repair it at its source, even if that touches several methods.",
  },
  {
    id: "defensive",
    name: "Defensive",
    strategy: "Boundaries, async races, precision and input guards",
    temperature: 0.4,
    directive:
      "Hunt for boundary conditions, async interleavings / TOCTOU races, floating-point precision issues, and missing input validation. Fix them with explicit guards and atomic state updates.",
  },
  {
    id: "rewrite",
    name: "Rewrite",
    strategy: "Reimplements the buggy logic cleanly from first principles",
    temperature: 0.6,
    directive:
      "Ignore the existing implementation's approach. Re-derive the correct behaviour from the tests and the public API, then reimplement the module cleanly from first principles.",
  },
  {
    id: "contrarian",
    name: "Contrarian",
    strategy: "Distrusts the obvious trace; hunts side effects & off-by-ones",
    temperature: 0.7,
    directive:
      "Assume the obvious explanation from the stack trace is incomplete. Look for hidden side effects, shared mutable state, ordering assumptions, and off-by-one errors that the other failures might be symptoms of.",
  },
];

// Heterogeneous lanes: each strategy runs on a Fireworks ultra-fast open-weight model, so the
// race is 5 strategies × 4 models. All four are open weights served on Fireworks.
export const ULTRAFAST_DEEPSEEK_1214 = "accounts/fireworks/routers/deepseek-v4p1-flash-1214-ultrafast";
export const ULTRAFAST_DEEPSEEK_1017 = "accounts/fireworks/routers/deepseek-v4p1-flash-1017-ultrafast";
export const ULTRAFAST_KIMI = "accounts/fireworks/routers/kimi-k3p1-pro-ultrafast";
export const FAST_GLM = "accounts/fireworks/routers/glm-5p3-fast";

/** Default model per lane. Override with FIREWORKS_LANE_MODELS (see laneModelsFromEnv). */
export const DEFAULT_LANE_MODELS: Record<LaneId, string> = {
  surgical: ULTRAFAST_DEEPSEEK_1214,
  structural: ULTRAFAST_KIMI,
  defensive: ULTRAFAST_DEEPSEEK_1017,
  rewrite: FAST_GLM,
  contrarian: ULTRAFAST_DEEPSEEK_1214,
};

/** Short human label for a model id, e.g. "DeepSeek V4.1 Flash 1214". */
export function laneModelLabel(model: string): string {
  const id = (model.split("/").pop() ?? model).replace(/-ultrafast$/, "");
  if (/^deepseek-v4p1-flash-1214/.test(id)) return "DeepSeek V4.1 Flash 1214";
  if (/^deepseek-v4p1-flash-1017/.test(id)) return "DeepSeek V4.1 Flash 1017";
  if (/^deepseek-v4p1-flash/.test(id)) return "DeepSeek V4.1 Flash";
  if (/^kimi-k3p1-pro/.test(id)) return "Kimi K3.1 Pro";
  if (/^kimi-k3/.test(id)) return "Kimi K3";
  if (/^glm-5p3/.test(id)) return "GLM 5.3 Flash";
  return id;
}

/**
 * Parse FIREWORKS_LANE_MODELS="surgical=modelA,rewrite=modelB,...". Unset lanes keep their default.
 * Unknown lane ids are ignored. Client-safe (reads process.env only when defined).
 */
export function laneModelsFromEnv(env: Record<string, string | undefined> = {}): Record<LaneId, string> {
  const out = { ...DEFAULT_LANE_MODELS };
  const raw = env.FIREWORKS_LANE_MODELS?.trim();
  if (!raw) return out;
  for (const pair of raw.split(",")) {
    const eq = pair.indexOf("=");
    if (eq === -1) continue;
    const id = pair.slice(0, eq).trim() as LaneId;
    const model = pair.slice(eq + 1).trim();
    if (model && id in out) out[id] = model;
  }
  return out;
}

/** Per-lane metadata. Accepts either one shared model id or a model per lane. */
export function laneMetas(models: string | Partial<Record<LaneId, string>>): LaneMeta[] {
  return LANE_SPECS.map((spec, i) => ({
    id: spec.id,
    index: i + 1,
    name: spec.name,
    strategy: spec.strategy,
    temperature: spec.temperature,
    model: typeof models === "string" ? models : (models[spec.id] ?? DEFAULT_LANE_MODELS[spec.id]),
  }));
}
