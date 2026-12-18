# Tachyon — Product & Technical Specification

> **Tagline:** *Sub-second speculative patch racing. 5 parallel AI fixes race against a real test sandbox — the first verified green patch wins.*

---

## 1. Why Tachyon Wins First Place
- **Speed is the core mechanic:** On normal LLMs, testing 5 competing bug-fix hypotheses sequentially takes 60–180 seconds. Powered by Fireworks ultra-fast open-weight models (1,200+ tok/s), Tachyon races all 5 hypotheses in parallel and verifies them against a real test oracle in **~2–4 seconds**.
- **True Open + Closed routing:**
  - **Tier 1 (Ultra-Fast Open Models):** 5 parallel speculative lanes with distinct debugging strategies race to produce a verified passing patch.
  - **Tier 2 (Closed Frontier Escalation):** If all 5 fast lanes fail on a deeply tricky invariant bug, Tachyon bundles all 5 failed diffs + their real sandbox stderr traces and escalates to a closed frontier model (Claude / GPT) to synthesize a deep architectural fix — then verifies *that* in the sandbox too.
- **Deterministic Oracle:** Zero hallucinated "looks good to me" reviews. Every lane is judged strictly by real test execution (`PASS` / `FAIL`).

---

## 2. The 5 Speculative Race Lanes

Each lane receives the buggy source file, the failing test file, and the initial failing test output — plus a distinct **debugging persona/strategy** so the 5 lanes explore genuinely different hypotheses instead of generating 5 identical patches:

| Lane | Name | Strategy | Temperature |
|---|---|---|---|
| **1** | **Surgical** | Minimalist 1–5 line fix targeting the exact failing assertion/line. | `0.2` |
| **2** | **Structural** | Identifies and repairs the underlying state/invariant/data-structure flaw. | `0.4` |
| **3** | **Defensive** | Focuses on boundary conditions, concurrency/async races, precision, and guards. | `0.4` |
| **4** | **Rewrite** | Cleanly reimplements the buggy function/method from first principles. | `0.6` |
| **5** | **Contrarian** | Questions the obvious stack trace; looks for subtle side effects, mutability, or off-by-one assumptions. | `0.7` |

### Output Format Contract (Critical for Speed & Reliability)
Every lane prompt instructs the model to output ONLY the complete, runnable fixed TypeScript/JS file inside a single fenced code block (` ```ts ... ``` `) with a 1-line `// HYPOTHESIS: ...` comment at the top.
- Why full file instead of unified diff? LLMs frequently produce malformed line numbers in unified diffs; outputting the clean target module (kept under ~120 lines per scenario) is ~300–500 tokens — which takes **<0.5 seconds** at 1,200 tok/s and guarantees 100% clean application in the sandbox!
- We compute the exact unified & side-by-side diff deterministically on the server using the `diff` npm package.

---

## 3. Sandbox Verification Engine (`src/lib/sandbox.ts`)

1. Creates an isolated directory `/tmp/tachyon-sandbox-<id>/`.
2. Writes `solution.ts` (the candidate code) and `solution.test.ts` (the test suite).
3. Executes tests via Node's native test runner or Vitest (note: `npx tsx --test solution.test.ts` or `node --experimental-strip-types --test` on Node 22+ is **blazingly fast**, ~150–300ms startup vs 1.5s for Vitest! Detect Node version and prefer `node --test` / `tsx --test` for sub-300ms sandbox execution!).
4. Enforces an 8,000ms timeout (`AbortController` / `timeout` option).
5. Captures `passed: boolean`, `durationMs: number`, `testsPassed: number`, `testsTotal: number`, `stdout`, `stderr`.
6. Deletes the temp directory in `finally`.

---

## 4. SSE Event Protocol (`POST /api/race`)

Request body:
```ts
{
  scenarioId?: string;
  code: string;
  testCode: string;
  filename?: string;
  forceEscalationDemo?: boolean; // optional toggle to demonstrate Tier 2 escalation live
}
```

Streamed SSE events (`data: <JSON>\n\n`):
- `race:start` — `{ raceId, baselineFailure: { stdout, stderr, durationMs }, lanes: LaneMeta[] }`
- `lane:token` — `{ laneId, chunk, totalTokens, tokPerSec, elapsedMs }`
- `lane:testing` — `{ laneId, hypothesis, code, diff, generationMs, tokPerSec }`
- `lane:result` — `{ laneId, passed, testDurationMs, totalMs, testsPassed, testsTotal, stdout, stderr, isWinner }`
- `escalation:start` — `{ reason, failedLanesCount, model }` (fired only if all 5 fast lanes fail)
- `escalation:token` — `{ chunk, totalTokens, tokPerSec, elapsedMs }`
- `escalation:result` — `{ passed, hypothesis, code, diff, testDurationMs, totalMs, stdout, stderr }`
- `race:complete` — `{ winnerLaneId: string | "escalation" | null, ttgpMs: number | null, aggregateTokPerSec: number, sequentialEstimateMs: number, speedupFactor: number }`

*(Note: When the FIRST lane passes, immediately emit `isWinner: true` and update TTGP so the UI celebrates immediately — let the other 4 lanes finish their final ~0.5s so the user sees the complete race scoreboard and speedup comparison!)*

---

## 5. Preloaded Showcase Scenarios (`src/lib/scenarios.ts`)

All 4 scenarios must be realistic, self-contained TypeScript modules (~50–90 lines) with 4–6 rigorous unit tests that **genuinely fail** out of the box:

1. **Async Token-Bucket Rate Limiter (Concurrency & Burst Bug)**
   - Bug: Refill math uses stale timestamp + async `acquire()` has a TOCTOU race under `Promise.all` burst traffic and allows negative token debt.
   - Tests: Burst concurrency, refill precision over time, strict capacity cap, rejection behavior.

2. **Multi-Currency Ledger Reconciler (IEEE-754 Drift & Rounding Bug)**
   - Bug: Splits invoices/payouts using raw JS floats (`0.1 + 0.2`), loses pennies on 3-way splits, and mutates input ledger entries.
   - Tests: Exact cent conservation (sum of splits === total), largest-remainder penny distribution, immutability, multi-currency conversion.

3. **LRU Cache with TTL & Stampede Coalescing (Stale Eviction Bug)**
   - Bug: Concurrent `getOrCompute(key, fetcher)` calls trigger duplicate upstream fetches (cache stampede), failed fetches poison the cache forever, and expired entries aren't evicted before capacity check.
   - Tests: Single-flight coalescing under 10 concurrent calls, failed promise eviction, TTL expiration, true LRU recency update on `get()`.

4. **DAG Task Scheduler with Cycle Detection & Priority (Subtle Graph Invariant Bug)**
   - Bug: Topological sort breaks tie-breaking priority order, misses indirect cycles in disconnected components, and fails to propagate upstream failure cancellation.
   - Tests: Priority-ordered topological execution, deep cycle detection, disconnected graph handling, upstream failure propagation.

---

## 6. UI Layout & Demo Flow

### Above-the-Fold Mission Control Layout
1. **Header Bar:** Tachyon logo + live status indicator + **Scenario Selector pills** (4 preloaded bugs + **"Custom Code"** tab) + **"Launch Race" (`⌘↵`)** primary CTA.
2. **Telemetry Strip (4 live KPIs):**
   - **Aggregate Speed:** `X,XXX tok/s` (live sum across active lanes)
   - **Time to First Green Patch (TTGP):** `X.XXs`
   - **Speedup vs Sequential:** `X.X× faster`
   - **Active Routing Tier:** `Open Ultra-Fast (5×)` → flips to `Closed Escalation` if Tier 2 triggers
3. **Failing Baseline Bar (collapsible):** Shows the exact failing test error right before the race starts so judges see the real failure first.
4. **5-Lane Live Race Track (5-column desktop grid / responsive cards):**
   - Each card shows: Lane name & strategy badge, live `tok/s` counter, status pill (`IDLE` → `STREAMING` → `TESTING` → `WINNER ✓` / `PASSED ✓` / `FAILED ✗`), live streaming hypothesis + code preview, and clickable **Test Log / Diff** inspector.
   - Winning lane glows emerald with a `#1 WINNER — 2.1s` badge!
5. **Winning Patch & Diff Drawer:**
   - Clean side-by-side / unified diff of the winning patch.
   - **"Apply & Re-verify in Sandbox"** button (re-runs tests cleanly on the patched code to prove 100% green).
   - **"Download `.patch`"** button.

---

## 7. Environment Variables
See `.env.example`.
- `FIREWORKS_API_KEY`: Required for Tier 1 ultra-fast open-weight lanes.
- `FIREWORKS_FAST_MODEL`: Defaults to a fast Fireworks open-weight coding model (configurable in `.env.local`, e.g., `accounts/fireworks/models/qwen3-coder-480b-a35b-instruct` or `accounts/fireworks/models/deepseek-v3p1` — check your Fireworks model library for the fastest Ultra-fast enabled model).
- `ANTHROPIC_API_KEY` (optional): Enables Tier 2 closed-model escalation with Claude (`claude-sonnet-4-5` or configurable).
- `OPENAI_API_KEY` (optional): Alternative Tier 2 closed-model escalation.
