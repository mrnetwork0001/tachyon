// Preloaded showcase scenarios: realistic, self-contained buggy TypeScript modules with real
// node:test suites that genuinely fail out of the box. The sandbox writes `code` to solution.ts
// and `testCode` to solution.test.ts.
//
// NOTE: scenario sources intentionally contain no template literals so they can live inside
// the template strings below without escaping.

import type { Scenario } from "./types";

// ─── 1. Async Token-Bucket Rate Limiter ─────────────────────────────────────

const rateLimiterCode = `// Token-bucket rate limiter guarding the public API gateway.
// Each API key gets a bucket: requests spend tokens, tokens refill continuously.

export interface Clock {
  now(): number;
}

export interface TokenBucketOptions {
  /** Maximum burst size (bucket capacity). */
  capacity: number;
  /** Steady-state refill rate. */
  refillPerSecond: number;
  /** Injectable clock in ms. Defaults to Date.now. */
  clock?: Clock;
  /** Async metrics hook invoked for every granted request. */
  onConsume?: (cost: number) => Promise<void> | void;
}

const systemClock: Clock = { now: () => Date.now() };

export class TokenBucket {
  private tokens: number;
  private lastRefill: number;
  private readonly capacity: number;
  private readonly refillPerSecond: number;
  private readonly clock: Clock;
  private readonly onConsume?: (cost: number) => Promise<void> | void;

  constructor(options: TokenBucketOptions) {
    if (!(options.capacity > 0)) throw new RangeError("capacity must be positive");
    if (!(options.refillPerSecond > 0)) throw new RangeError("refillPerSecond must be positive");
    this.capacity = options.capacity;
    this.refillPerSecond = options.refillPerSecond;
    this.clock = options.clock ?? systemClock;
    this.onConsume = options.onConsume;
    this.tokens = options.capacity;
    this.lastRefill = this.clock.now();
  }

  /** Credit the tokens earned since the last refill. */
  private refill(): void {
    const now = this.clock.now();
    const elapsedSeconds = (now - this.lastRefill) / 1000;
    if (elapsedSeconds <= 0) return;
    this.tokens += elapsedSeconds * this.refillPerSecond;
  }

  /** Whole tokens currently available. */
  available(): number {
    this.refill();
    return Math.floor(this.tokens);
  }

  /**
   * Try to spend \`cost\` tokens. Resolves true if granted, false if the caller
   * should back off and retry later.
   */
  async acquire(cost = 1): Promise<boolean> {
    this.refill();
    if (this.tokens < cost) return false;
    await this.onConsume?.(cost);
    this.tokens -= cost;
    return true;
  }
}
`;

const rateLimiterTests = `import { test } from "node:test";
import assert from "node:assert/strict";
import { TokenBucket } from "./solution";

function fakeClock(start = 1_700_000_000_000) {
  let t = start;
  return {
    now: () => t,
    advance: (ms: number) => {
      t += ms;
    },
  };
}

async function drain(bucket: TokenBucket, n: number) {
  for (let i = 0; i < n; i++) assert.equal(await bucket.acquire(), true, "drain #" + i);
}

test("burst: 10 concurrent acquires against capacity 5 grant exactly 5", async () => {
  const clock = fakeClock();
  let metered = 0;
  const bucket = new TokenBucket({
    capacity: 5,
    refillPerSecond: 1,
    clock,
    onConsume: async () => {
      metered++;
    },
  });
  const results = await Promise.all(Array.from({ length: 10 }, () => bucket.acquire()));
  assert.equal(results.filter(Boolean).length, 5, "granted count");
  assert.equal(metered, 5, "metrics hook should fire once per granted request");
  assert.equal(bucket.available(), 0, "bucket must never go into negative token debt");
});

test("refill credits elapsed time exactly once", async () => {
  const clock = fakeClock();
  const bucket = new TokenBucket({ capacity: 10, refillPerSecond: 2, clock });
  await drain(bucket, 10);
  clock.advance(1000);
  assert.equal(bucket.available(), 2);
  assert.equal(bucket.available(), 2, "reading the bucket twice must not double-credit");
});

test("fractional refill precision across many small ticks", async () => {
  const clock = fakeClock();
  const bucket = new TokenBucket({ capacity: 10, refillPerSecond: 3, clock });
  await drain(bucket, 10);
  const seen: number[] = [];
  for (let i = 0; i < 4; i++) {
    clock.advance(250);
    seen.push(bucket.available());
  }
  assert.deepEqual(seen, [0, 1, 2, 3]);
});

test("bucket never exceeds capacity after a long idle period", async () => {
  const clock = fakeClock();
  const bucket = new TokenBucket({ capacity: 5, refillPerSecond: 1, clock });
  clock.advance(60_000);
  assert.equal(bucket.available(), 5);
  const results = await Promise.all(Array.from({ length: 8 }, () => bucket.acquire()));
  assert.equal(results.filter(Boolean).length, 5);
});

test("rejects requests that can never be satisfied", async () => {
  const bucket = new TokenBucket({ capacity: 10, refillPerSecond: 1, clock: fakeClock() });
  await assert.rejects(bucket.acquire(11), RangeError);
  await assert.rejects(bucket.acquire(0), RangeError);
  await assert.rejects(bucket.acquire(-2), RangeError);
});

test("a denied acquire does not consume tokens", async () => {
  const bucket = new TokenBucket({ capacity: 3, refillPerSecond: 1, clock: fakeClock() });
  assert.equal(await bucket.acquire(2), true);
  assert.equal(await bucket.acquire(2), false);
  assert.equal(bucket.available(), 1);
});
`;

// ─── 2. Multi-Currency Ledger Reconciler ────────────────────────────────────

const ledgerCode = `// Multi-currency ledger utilities used by the payouts service to split invoices
// between parties and reconcile account balances before settlement.

export type Currency = "USD" | "EUR" | "JPY";

export interface LedgerEntry {
  id: string;
  account: string;
  /** Major units, e.g. 12.34 USD or 1500 JPY. */
  amount: number;
  currency: Currency;
}

/** rates[from][to] = units of \`to\` per 1 unit of \`from\`. */
export type FxRates = Partial<Record<Currency, Partial<Record<Currency, number>>>>;

const MINOR_UNITS: Record<Currency, number> = { USD: 2, EUR: 2, JPY: 0 };

function roundTo(amount: number, currency: Currency): number {
  const factor = 10 ** MINOR_UNITS[currency];
  return Math.round(amount * factor) / factor;
}

/** Split \`total\` evenly across \`parties\` (e.g. a shared invoice). */
export function splitEvenly(total: number, parties: number, currency: Currency): number[] {
  if (!Number.isInteger(parties) || parties <= 0) {
    throw new RangeError("parties must be a positive integer");
  }
  const share = roundTo(total / parties, currency);
  return Array.from({ length: parties }, () => share);
}

/** Split \`total\` proportionally to \`weights\` (e.g. revenue-share agreements). */
export function splitByWeights(total: number, weights: number[], currency: Currency): number[] {
  const weightSum = weights.reduce((a, b) => a + b, 0);
  if (weights.length === 0 || weightSum <= 0) {
    throw new RangeError("weights must sum to a positive number");
  }
  const factor = 10 ** MINOR_UNITS[currency];
  const shares = weights.map((w) => Math.floor(((total * w) / weightSum) * factor) / factor);
  const allocated = shares.reduce((a, b) => a + b, 0);
  shares[shares.length - 1] += total - allocated;
  return shares;
}

/** Convert entries into \`target\` currency for consolidated reporting. */
export function convertEntries(entries: LedgerEntry[], target: Currency, rates: FxRates): LedgerEntry[] {
  return entries.map((entry) => {
    if (entry.currency !== target) {
      const rate = rates[entry.currency]?.[target];
      if (rate === undefined) throw new Error("missing FX rate " + entry.currency + "->" + target);
      entry.amount = entry.amount * rate;
      entry.currency = target;
    }
    return entry;
  });
}

/** Net balance per account. All entries must share one currency. */
export function reconcile(entries: LedgerEntry[]): Map<string, number> {
  const balances = new Map<string, number>();
  for (const entry of entries) {
    balances.set(entry.account, (balances.get(entry.account) ?? 0) + entry.amount);
  }
  return balances;
}
`;

const ledgerTests = `import { test } from "node:test";
import assert from "node:assert/strict";
import { splitEvenly, splitByWeights, convertEntries, reconcile, type LedgerEntry } from "./solution";

const toCents = (xs: number[]) => xs.reduce((sum, x) => sum + Math.round(x * 100), 0);

test("even split conserves every cent (largest-remainder, first parties absorb the extra)", () => {
  assert.deepEqual(splitEvenly(100, 3, "USD"), [33.34, 33.33, 33.33]);
  assert.deepEqual(splitEvenly(0.05, 3, "USD"), [0.02, 0.02, 0.01]);
  assert.deepEqual(splitEvenly(1000, 3, "JPY"), [334, 333, 333]);
  assert.equal(toCents(splitEvenly(19.99, 7, "EUR")), 1999);
});

test("weighted split uses largest-remainder penny distribution", () => {
  // exact shares: 4.2857.., 4.2857.., 1.4285.. -> the leftover cents go to the
  // largest fractional remainders (index 2, then index 0 on a tie), not to the last party.
  const shares = splitByWeights(10, [3, 3, 1], "USD");
  assert.deepEqual(shares, [4.29, 4.28, 1.43]);
  assert.equal(toCents(shares), 1000);
  const payout = splitByWeights(1234.56, [50, 30, 20], "USD");
  assert.deepEqual(payout, [617.28, 370.37, 246.91]);
});

test("currency conversion does not mutate the input ledger", () => {
  const entries: LedgerEntry[] = [
    { id: "e1", account: "acme", amount: 1234, currency: "JPY" },
    { id: "e2", account: "acme", amount: 10.5, currency: "USD" },
  ];
  const snapshot = structuredClone(entries);
  const converted = convertEntries(entries, "USD", { JPY: { USD: 0.0067 } });
  assert.deepEqual(entries, snapshot, "input entries were mutated");
  assert.notEqual(converted[0], entries[0], "converted entries must be new objects");
});

test("converted amounts are rounded to the target currency's minor units", () => {
  const toUsd = convertEntries(
    [{ id: "e1", account: "acme", amount: 1234, currency: "JPY" }],
    "USD",
    { JPY: { USD: 0.0067 } },
  );
  assert.deepEqual(toUsd, [{ id: "e1", account: "acme", amount: 8.27, currency: "USD" }]);
  const toJpy = convertEntries(
    [{ id: "e2", account: "beta", amount: 10.5, currency: "USD" }],
    "JPY",
    { USD: { JPY: 151.37 } },
  );
  assert.equal(toJpy[0].amount, 1589);
});

test("reconcile nets balances to exact cents", () => {
  const balances = reconcile([
    { id: "1", account: "acme", amount: 0.1, currency: "USD" },
    { id: "2", account: "acme", amount: 0.2, currency: "USD" },
    { id: "3", account: "acme", amount: -0.05, currency: "USD" },
    { id: "4", account: "beta", amount: 19.99, currency: "USD" },
    { id: "5", account: "beta", amount: 0.01, currency: "USD" },
  ]);
  assert.equal(balances.get("acme"), 0.25);
  assert.equal(balances.get("beta"), 20);
});
`;

// ─── 3. LRU Cache with TTL & Stampede Coalescing ────────────────────────────

const lruCode = `// In-process TTL + LRU cache fronting the pricing service.
// getOrCompute() is the hot path: on a miss it calls the upstream fetcher.

export interface Clock {
  now(): number;
}

export interface CacheOptions {
  capacity: number;
  ttlMs: number;
  clock?: Clock;
}

interface Entry<V> {
  value: V;
  expiresAt: number;
}

export class TtlLruCache<V> {
  private readonly entries = new Map<string, Entry<V>>();
  private readonly failures = new Map<string, unknown>();
  private readonly capacity: number;
  private readonly ttlMs: number;
  private readonly clock: Clock;

  constructor(options: CacheOptions) {
    if (!(options.capacity > 0)) throw new RangeError("capacity must be positive");
    this.capacity = options.capacity;
    this.ttlMs = options.ttlMs;
    this.clock = options.clock ?? { now: () => Date.now() };
  }

  get size(): number {
    return this.entries.size;
  }

  get(key: string): V | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= this.clock.now()) {
      this.entries.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: string, value: V, ttlMs = this.ttlMs): void {
    if (!this.entries.has(key) && this.entries.size >= this.capacity) {
      const oldest = this.entries.keys().next().value;
      if (oldest !== undefined) this.entries.delete(oldest);
    }
    this.entries.set(key, { value, expiresAt: this.clock.now() + ttlMs });
  }

  async getOrCompute(key: string, fetcher: (key: string) => Promise<V>): Promise<V> {
    const cached = this.get(key);
    if (cached !== undefined) return cached;
    if (this.failures.has(key)) throw this.failures.get(key);
    try {
      const value = await fetcher(key);
      this.set(key, value);
      return value;
    } catch (err) {
      // Remember failures so a flapping upstream isn't hammered with retries.
      this.failures.set(key, err);
      throw err;
    }
  }
}
`;

const lruTests = `import { test } from "node:test";
import assert from "node:assert/strict";
import { TtlLruCache } from "./solution";

function fakeClock(start = 0) {
  let t = start;
  return {
    now: () => t,
    advance: (ms: number) => {
      t += ms;
    },
  };
}

const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

test("coalesces 10 concurrent misses into a single upstream fetch", async () => {
  const cache = new TtlLruCache<string>({ capacity: 10, ttlMs: 1000, clock: fakeClock() });
  let calls = 0;
  const fetcher = async (key: string) => {
    calls++;
    await tick();
    return "price:" + key;
  };
  const results = await Promise.all(Array.from({ length: 10 }, () => cache.getOrCompute("sku-1", fetcher)));
  assert.equal(calls, 1, "upstream was stampeded");
  assert.deepEqual(new Set(results), new Set(["price:sku-1"]));
  assert.equal(await cache.getOrCompute("sku-1", fetcher), "price:sku-1");
  assert.equal(calls, 1, "second read should be a cache hit");
});

test("a failed fetch is not cached: the next call retries upstream", async () => {
  const cache = new TtlLruCache<number>({ capacity: 10, ttlMs: 1000, clock: fakeClock() });
  let attempts = 0;
  const flaky = async () => {
    attempts++;
    await tick();
    if (attempts === 1) throw new Error("upstream 503");
    return 42;
  };
  const first = await Promise.allSettled([cache.getOrCompute("k", flaky), cache.getOrCompute("k", flaky)]);
  assert.deepEqual(first.map((r) => r.status), ["rejected", "rejected"]);
  assert.equal(await cache.getOrCompute("k", flaky), 42);
  assert.equal(attempts, 2);
});

test("TTL expiry: entries vanish exactly at expiresAt and are refetched", async () => {
  const clock = fakeClock();
  const cache = new TtlLruCache<number>({ capacity: 4, ttlMs: 1000, clock });
  cache.set("a", 1);
  clock.advance(999);
  assert.equal(cache.get("a"), 1);
  clock.advance(1);
  assert.equal(cache.get("a"), undefined);
  let calls = 0;
  assert.equal(await cache.getOrCompute("a", async () => ++calls), 1);
});

test("expired entries are purged before evicting a live entry", () => {
  const clock = fakeClock();
  const cache = new TtlLruCache<number>({ capacity: 2, ttlMs: 10_000, clock });
  cache.set("a", 1);
  cache.set("b", 2, 100);
  clock.advance(200); // "b" is now expired, "a" is still live
  cache.set("c", 3);
  assert.equal(cache.size, 2);
  assert.equal(cache.get("a"), 1, "live entry was evicted while an expired one was kept");
  assert.equal(cache.get("c"), 3);
});

test("get() refreshes LRU recency", () => {
  const cache = new TtlLruCache<number>({ capacity: 2, ttlMs: 10_000, clock: fakeClock() });
  cache.set("a", 1);
  cache.set("b", 2);
  assert.equal(cache.get("a"), 1); // "a" is now most recently used
  cache.set("c", 3);
  assert.equal(cache.get("a"), 1);
  assert.equal(cache.get("b"), undefined);
  assert.equal(cache.get("c"), 3);
});
`;

// ─── 4. DAG Task Scheduler ──────────────────────────────────────────────────

const dagCode = `// Build-pipeline scheduler: orders tasks by dependencies (highest priority first
// among tasks that are ready), detects cycles, and runs them, cancelling
// everything downstream of a failure.

export interface Task {
  id: string;
  deps: string[];
  /** Higher runs first among ready tasks; ties are broken by id ascending. */
  priority: number;
  run: () => Promise<void> | void;
}

export type TaskStatus = "ok" | "failed" | "cancelled";

export class CycleError extends Error {
  readonly cycle: string[];
  constructor(cycle: string[]) {
    super("dependency cycle detected: " + cycle.join(" -> "));
    this.name = "CycleError";
    this.cycle = cycle;
  }
}

function byPriority(a: Task, b: Task): number {
  return b.priority - a.priority || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

function assertAcyclic(tasks: Task[], children: Map<string, string[]>): void {
  const state = new Map<string, "visiting" | "done">();
  const stack: string[] = [];
  const visit = (id: string): void => {
    if (state.get(id) === "done") return;
    if (state.get(id) === "visiting") {
      throw new CycleError([...stack.slice(stack.indexOf(id)), id]);
    }
    state.set(id, "visiting");
    stack.push(id);
    for (const child of children.get(id) ?? []) visit(child);
    stack.pop();
    state.set(id, "done");
  };
  // Walk downstream from every entry point of the graph.
  for (const task of tasks) if (task.deps.length === 0) visit(task.id);
}

export function topoOrder(tasks: Task[]): string[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const children = new Map<string, string[]>();
  const indegree = new Map<string, number>();
  for (const task of tasks) {
    indegree.set(task.id, task.deps.length);
    for (const dep of task.deps) {
      if (!byId.has(dep)) throw new Error("unknown dependency " + dep + " of " + task.id);
      children.set(dep, [...(children.get(dep) ?? []), task.id]);
    }
  }
  assertAcyclic(tasks, children);

  const ready = tasks.filter((t) => t.deps.length === 0).sort(byPriority);
  const order: string[] = [];
  while (ready.length > 0) {
    const task = ready.shift()!;
    order.push(task.id);
    for (const childId of children.get(task.id) ?? []) {
      const remaining = indegree.get(childId)! - 1;
      indegree.set(childId, remaining);
      if (remaining === 0) ready.push(byId.get(childId)!);
    }
  }
  return order;
}

export async function runAll(tasks: Task[]): Promise<Record<string, TaskStatus>> {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const status: Record<string, TaskStatus> = {};
  for (const id of topoOrder(tasks)) {
    const task = byId.get(id)!;
    if (task.deps.some((dep) => status[dep] === "cancelled")) {
      status[id] = "cancelled";
      continue;
    }
    try {
      await task.run();
      status[id] = "ok";
    } catch {
      status[id] = "failed";
    }
  }
  return status;
}
`;

const dagTests = `import { test } from "node:test";
import assert from "node:assert/strict";
import { topoOrder, runAll, CycleError, type Task } from "./solution";

const noop = () => {};
const t = (id: string, deps: string[] = [], priority = 0, run: Task["run"] = noop): Task => ({ id, deps, priority, run });

function assertRespectsDeps(order: string[], tasks: Task[]) {
  for (const task of tasks) {
    for (const dep of task.deps) {
      assert.ok(order.indexOf(dep) < order.indexOf(task.id), dep + " must run before " + task.id);
    }
  }
}

test("newly-ready tasks are scheduled by priority, not arrival order", () => {
  const tasks = [t("a", [], 10), t("c", [], 1), t("e", [], 3), t("b", ["a"], 5), t("d", ["b"], 7)];
  assert.deepEqual(topoOrder(tasks), ["a", "b", "d", "e", "c"]);
});

test("detects an indirect cycle in a disconnected component", () => {
  const tasks = [t("build"), t("test", ["build"]), t("x", ["z"]), t("y", ["x"]), t("z", ["y"])];
  assert.throws(
    () => topoOrder(tasks),
    (err: unknown) =>
      err instanceof CycleError && ["x", "y", "z"].every((id) => (err as CycleError).cycle.includes(id)),
  );
});

test("detects a deep cycle reachable from a root", () => {
  const tasks = [t("root"), t("a", ["root", "d"]), t("b", ["a"]), t("c", ["b"]), t("d", ["c"])];
  assert.throws(() => topoOrder(tasks), CycleError);
});

test("disconnected graphs: every component is scheduled and deps are respected", () => {
  const tasks = [t("x1"), t("x2", ["x1"]), t("y1"), t("y2", ["y1"]), t("y3", ["y2", "x1"]), t("solo")];
  const order = topoOrder(tasks);
  assert.equal(order.length, tasks.length);
  assert.deepEqual([...order].sort(), tasks.map((task) => task.id).sort());
  assertRespectsDeps(order, tasks);
});

test("a failure cancels everything downstream (transitively) but not siblings", async () => {
  const ran: string[] = [];
  const job = (id: string, deps: string[], fail = false) =>
    t(id, deps, 0, async () => {
      ran.push(id);
      if (fail) throw new Error(id + " failed");
    });
  const status = await runAll([
    job("build", []),
    job("unit", ["build"], true),
    job("lint", ["build"]),
    job("deploy", ["unit", "lint"]),
    job("notify", ["deploy"]),
  ]);
  assert.deepEqual(status, { build: "ok", unit: "failed", lint: "ok", deploy: "cancelled", notify: "cancelled" });
  assert.ok(!ran.includes("deploy"), "deploy must never run after an upstream failure");
  assert.ok(!ran.includes("notify"), "notify must never run after an upstream failure");
});
`;

// ─── Registry ───────────────────────────────────────────────────────────────

export const SCENARIOS: Scenario[] = [
  {
    id: "token-bucket",
    title: "Async Token-Bucket Rate Limiter",
    subtitle: "Burst traffic blows through the limit and goes into token debt",
    tags: ["concurrency", "async", "time"],
    difficulty: "gnarly",
    description:
      "Under Promise.all burst traffic the gateway grants more requests than the bucket holds and the balance goes negative. Refill over-credits on repeated reads, idle buckets overflow their capacity, and impossible requests are silently denied instead of rejected.",
    filename: "rate-limiter.ts",
    code: rateLimiterCode,
    testCode: rateLimiterTests,
  },
  {
    id: "ledger-reconciler",
    title: "Multi-Currency Ledger Reconciler",
    subtitle: "IEEE-754 drift loses pennies and mutates the ledger",
    tags: ["money", "floating-point", "immutability"],
    difficulty: "hard",
    description:
      "Invoice splits leak or invent cents ($100 / 3 = $99.99), weighted payouts dump the rounding remainder on the last party, FX conversion rewrites the caller's ledger entries in place, and reconciled balances come out as 0.25000000000000006.",
    filename: "ledger.ts",
    code: ledgerCode,
    testCode: ledgerTests,
  },
  {
    id: "lru-stampede",
    title: "LRU Cache with TTL & Stampede Coalescing",
    subtitle: "Cache stampede, poisoned failures, wrong evictions",
    tags: ["caching", "async", "data-structures"],
    difficulty: "gnarly",
    description:
      "Ten concurrent misses fire ten upstream fetches, one failed fetch poisons the key forever, expired entries survive while live ones are evicted, and reads never refresh LRU recency.",
    filename: "ttl-lru-cache.ts",
    code: lruCode,
    testCode: lruTests,
  },
  {
    id: "dag-scheduler",
    title: "DAG Task Scheduler",
    subtitle: "Priority order, hidden cycles, and failure propagation",
    tags: ["graphs", "scheduling", "invariants"],
    difficulty: "brutal",
    description:
      "Newly-unblocked tasks run in arrival order instead of priority order, a cycle in a disconnected component silently drops tasks instead of throwing, and a failed step does not cancel its downstream dependents.",
    filename: "dag-scheduler.ts",
    code: dagCode,
    testCode: dagTests,
  },
];

export function getScenario(id: string): Scenario | undefined {
  return SCENARIOS.find((scenario) => scenario.id === id);
}
