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

export function laneMetas(model: string): LaneMeta[] {
  return LANE_SPECS.map((spec, i) => ({
    id: spec.id,
    index: i + 1,
    name: spec.name,
    strategy: spec.strategy,
    temperature: spec.temperature,
    model,
  }));
}
