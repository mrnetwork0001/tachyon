# Tachyon race report — Async Token-Bucket Rate Limiter

Generated 2026-12-19 13:52:37 UTC · `rate-limiter.ts`

## Summary

| Field | Value |
| --- | --- |
| Winner | L1 Surgical — DeepSeek V4.1 Flash 1214 (deepseek-v4p1-flash-1214-ultrafast) |
| First green patch (TTGP, measured) | 1.344s |
| Aggregate tok/s (measured) | 1,811 tok/s |
| Sequential estimate (est.) | 6.84s (parallel wall 1.46s) |
| Speedup vs sequential (est.) | 4.70× |
| Total tokens | 2,430 |
| Prompt tokens | 4,349 |
| Estimated cost (USD, est.) | $0.0038 |
| Frontier comparison (USD, est.) | $0.21 |
| Stopped on first green | structural, defensive, rewrite (est. 3,284 tokens saved) |

## Baseline (real sandbox run)

- Tests passed: 1 / 6
- Duration: 164 ms (0.164s)

```text
✖ failing tests:

test at solution.test.ts:19:1
✖ burst: 10 concurrent acquires against capacity 5 grant exactly 5 (1.060625ms)
  AssertionError [ERR_ASSERTION]: granted count
  
  10 !== 5
  
      at TestContext.<anonymous> (solution.test.ts:31:10)
    generatedMessage: false,
    code: 'ERR_ASSERTION',
    actual: 10,
    expected: 5,
    operator: 'strictEqual',
    diff: 'simple'
  }

test at solution.test.ts:36:1
✖ refill credits elapsed time exactly once (0.226875ms)
  AssertionError [ERR_ASSERTION]: reading the bucket twice must not double-credit
  
  4 !== 2
  
      at TestContext.<anonymous> (solution.test.ts:42:10)
    generatedMessage: false,
    code: 'ERR_ASSERTION',
    actual: 4,
    expected: 2,
    operator: 'strictEqual',
    diff: 'simple'
  }

test at solution.test.ts:45:1
✖ fractional refill precision across many small ticks (0.652334ms)
  AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal:
  + actual - expected
  
    [
      0,
  -   1,
      2,
  +   4,
  +   7
  -   3
    ]
  
      at TestContext.<anonymous> (solution.test.ts:54:10)
    generatedMessage: true,
    code: 'ERR_ASSERTION',
    actual: [Array],
    expected: [Array],
    operator: 'deepStrictEqual',
    diff: 'simple'
  }

test at solution.test.ts:57:1
✖ bucket never exceeds capacity after a long idle period (0.148625ms)
  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:
  
  65 !== 5
  
      at TestContext.<anonymous> (solution.test.ts:61:10)
    generatedMessage: true,
    code: 'ERR_ASSERTION',
    actual: 65,
    expected: 5,
    operator: 'strictEqual',
    diff: 'simple'
  }

test at solution.test.ts:66:1
✖ rejects requests that can never be satisfied (0.150542ms)
  AssertionError [ERR_ASSERTION]: Missing expected rejection (RangeError).
      at async TestContext.<anonymous> (solution.test.ts:68:3)
    generatedMessage: false,
    code: 'ERR_ASSERTION',
    actual: undefined,
    expected: [Function: RangeError],
    operator: 'rejects',
    diff: 'simple'
  }
```

## Lanes

### L1 Surgical — winner

- **Strategy:** Minimal 1–5 line fix aimed at the exact failing assertion
- **Model:** `accounts/fireworks/routers/deepseek-v4p1-flash-1214-ultrafast` (DeepSeek V4.1 Flash 1214)
- **Hypothesis:** refill never advanced lastRefill or capped at capacity, and acquire awaited the metrics hook before deducting tokens, allowing concurrent over-grants and missing cost validation.
- **Tokens:** 214
- **tok/s:** 1,691
- **Generation ms:** 1,181
- **Test ms:** 155
- **Total ms:** 1,344
- **Tests passed/total:** 6 / 6

**Diff**

```diff
===================================================================
--- a/rate-limiter.ts
+++ b/rate-limiter.ts
@@ -1,3 +1,4 @@
+// HYPOTHESIS: refill never advanced lastRefill or capped at capacity, and acquire awaited the metrics hook before deducting tokens, allowing concurrent over-grants and missing cost validation.
 // Token-bucket rate limiter guarding the public API gateway.
 // Each API key gets a bucket: requests spend tokens, tokens refill continuously.
 
@@ -42,7 +43,8 @@
     const now = this.clock.now();
     const elapsedSeconds = (now - this.lastRefill) / 1000;
     if (elapsedSeconds <= 0) return;
-    this.tokens += elapsedSeconds * this.refillPerSecond;
+    this.tokens = Math.min(this.capacity, this.tokens + elapsedSeconds * this.refillPerSecond);
+    this.lastRefill = now;
   }
 
   /** Whole tokens currently available. */
@@ -56,10 +58,13 @@
    * should back off and retry later.
    */
   async acquire(cost = 1): Promise<boolean> {
+    if (!(cost > 0) || cost > this.capacity) {
+      throw new RangeError("cost must be positive and no greater than capacity");
+    }
     this.refill();
     if (this.tokens < cost) return false;
-    await this.onConsume?.(cost);
     this.tokens -= cost;
+    await this.onConsume?.(cost);
     return true;
   }
 }
```

**Sandbox output**

```text
✔ burst: 10 concurrent acquires against capacity 5 grant exactly 5 (0.621ms)
✔ refill credits elapsed time exactly once (0.213125ms)
✔ fractional refill precision across many small ticks (0.438666ms)
✔ bucket never exceeds capacity after a long idle period (0.090792ms)
✔ rejects requests that can never be satisfied (0.227667ms)
✔ a denied acquire does not consume tokens (0.056583ms)
ℹ tests 6
ℹ suites 0
ℹ pass 6
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 70.059917
```

### L2 Structural — cancelled

- **Strategy:** Repairs the underlying state / invariant / data-structure flaw
- **Model:** `accounts/fireworks/routers/kimi-k3p1-pro-ultrafast` (Kimi K3.1 Pro)
- **Hypothesis:** —
- **Tokens:** 44
- **tok/s:** 127
- **Generation ms:** —
- **Test ms:** 0
- **Total ms:** 1,345
- **Tests passed/total:** 0 / 0

### L3 Defensive — cancelled

- **Strategy:** Boundaries, async races, precision and input guards
- **Model:** `accounts/fireworks/routers/deepseek-v4p1-flash-1017-ultrafast` (DeepSeek V4.1 Flash 1017)
- **Hypothesis:** —
- **Tokens:** 147
- **tok/s:** 216
- **Generation ms:** —
- **Test ms:** 0
- **Total ms:** 1,345
- **Tests passed/total:** 0 / 0

### L4 Rewrite — cancelled

- **Strategy:** Reimplements the buggy logic cleanly from first principles
- **Model:** `accounts/fireworks/routers/glm-5p3-fast` (GLM 5.3 Flash)
- **Hypothesis:** —
- **Tokens:** 50
- **tok/s:** 95
- **Generation ms:** —
- **Test ms:** 0
- **Total ms:** 1,345
- **Tests passed/total:** 0 / 0

### L5 Contrarian — passed

- **Strategy:** Distrusts the obvious trace; hunts side effects & off-by-ones
- **Model:** `accounts/fireworks/routers/deepseek-v4p1-flash-1214-ultrafast` (DeepSeek V4.1 Flash 1214)
- **Hypothesis:** refill never advanced lastRefill or clamped to capacity, and acquire checked/decremented around an await, so time was double-credited and concurrent requests overspent the bucket.
- **Tokens:** 245
- **tok/s:** 1,642
- **Generation ms:** 1,285
- **Test ms:** 163
- **Total ms:** 1,464
- **Tests passed/total:** 6 / 6

**Diff**

```diff
===================================================================
--- a/rate-limiter.ts
+++ b/rate-limiter.ts
@@ -1,3 +1,4 @@
+// HYPOTHESIS: refill never advanced lastRefill or clamped to capacity, and acquire checked/decremented around an await, so time was double-credited and concurrent requests overspent the bucket.
 // Token-bucket rate limiter guarding the public API gateway.
 // Each API key gets a bucket: requests spend tokens, tokens refill continuously.
 
@@ -27,8 +28,12 @@
   private readonly onConsume?: (cost: number) => Promise<void> | void;
 
   constructor(options: TokenBucketOptions) {
-    if (!(options.capacity > 0)) throw new RangeError("capacity must be positive");
-    if (!(options.refillPerSecond > 0)) throw new RangeError("refillPerSecond must be positive");
+    if (!(options.capacity > 0) || !Number.isFinite(options.capacity)) {
+      throw new RangeError("capacity must be positive");
+    }
+    if (!(options.refillPerSecond > 0) || !Number.isFinite(options.refillPerSecond)) {
+      throw new RangeError("refillPerSecond must be positive");
+    }
     this.capacity = options.capacity;
     this.refillPerSecond = options.refillPerSecond;
     this.clock = options.clock ?? systemClock;
@@ -42,7 +47,11 @@
     const now = this.clock.now();
     const elapsedSeconds = (now - this.lastRefill) / 1000;
     if (elapsedSeconds <= 0) return;
-    this.tokens += elapsedSeconds * this.refillPerSecond;
+    this.lastRefill = now;
+    this.tokens = Math.min(
+      this.capacity,
+      this.tokens + elapsedSeconds * this.refillPerSecond,
+    );
   }
 
   /** Whole tokens currently available. */
@@ -56,10 +65,18 @@
    * should back off and retry later.
    */
   async acquire(cost = 1): Promise<boolean> {
+    if (!Number.isFinite(cost) || cost <= 0 || cost > this.capacity) {
+      throw new RangeError("cost must be positive and no greater than capacity");
+    }
+
     this.refill();
     if (this.tokens < cost) return false;
-    await this.onConsume?.(cost);
+
+    // Reserve synchronously before any await so concurrent acquires cannot
+    // observe the same tokens and overspend the bucket.
     this.tokens -= cost;
+
+    await this.onConsume?.(cost);
     return true;
   }
 }
```

**Sandbox output**

```text
✔ burst: 10 concurrent acquires against capacity 5 grant exactly 5 (0.60875ms)
✔ refill credits elapsed time exactly once (0.152ms)
✔ fractional refill precision across many small ticks (0.477166ms)
✔ bucket never exceeds capacity after a long idle period (0.090458ms)
✔ rejects requests that can never be satisfied (0.242292ms)
✔ a denied acquire does not consume tokens (0.064708ms)
ℹ tests 6
ℹ suites 0
ℹ pass 6
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 68.752416
```

## Buggy source (original)

```ts
// Token-bucket rate limiter guarding the public API gateway.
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
   * Try to spend `cost` tokens. Resolves true if granted, false if the caller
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
```

## Test suite

```ts
import { test } from "node:test";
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
```

## Measured vs estimated

- Lane durations, aggregate tok/s, TTGP and test results are **measured** from real model streams and real sandbox runs.
- Sequential time is the **sum of lane durations** (an estimate of running the lanes one after another).
- Speedup is the **sequential estimate ÷ parallel wall time** (an estimate).
- USD costs are **estimates** from Fireworks list prices and a frontier list-price comparison for the same token counts — they are not invoices.

---

Generated by Tachyon — every PASS/FAIL in this report came from executing the tests in an isolated sandbox.
