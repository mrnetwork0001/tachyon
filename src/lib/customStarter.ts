// Starter content for the "Custom Code" tab: a small real bug judges can edit or replace.

export const CUSTOM_STARTER_CODE = `// Statistics helpers used by the latency dashboard.

/** Median of a list of samples. Must not reorder the caller's array. */
export function median(values: number[]): number {
  const sorted = values.sort();
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** p-th percentile (0-100) using nearest-rank. */
export function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.floor((p / 100) * sorted.length);
  return sorted[rank];
}
`;

export const CUSTOM_STARTER_TESTS = `import { test } from "node:test";
import assert from "node:assert/strict";
import { median, percentile } from "./solution";

test("median sorts numerically, not lexicographically", () => {
  assert.equal(median([10, 9, 2]), 9);
  assert.equal(median([100, 25, 3, 7]), 16);
});

test("median does not mutate its input", () => {
  const samples = [5, 1, 3];
  median(samples);
  assert.deepEqual(samples, [5, 1, 3]);
});

test("median of an empty list throws RangeError", () => {
  assert.throws(() => median([]), RangeError);
});

test("nearest-rank percentile", () => {
  const xs = [15, 20, 35, 40, 50];
  assert.equal(percentile(xs, 30), 20);
  assert.equal(percentile(xs, 100), 50);
  assert.equal(percentile(xs, 50), 35);
});
`;
