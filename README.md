# Tachyon — Live Speculative Patch Racer

**5 parallel AI patches race against a real test sandbox. The first verified green patch wins.**

When a test suite fails, Tachyon sends the failing code, the tests, and the real failure output to **5 parallel lanes** on a Fireworks ultra-fast open-weight model. Each lane follows a different debugging strategy. Every candidate patch runs against the real test suite in an isolated sandbox. The first one that passes wins, and you can apply it with one click.

If all 5 fast lanes fail, Tachyon escalates to **Tier 2**. A closed frontier model (Claude or GPT) receives all 5 failed diffs and their real sandbox traces and writes a deeper fix. That patch is verified in the sandbox too.

Every `PASSED` / `FAILED` badge comes from actually running the tests. Nothing is simulated.

## How it works

```text
 Browser (Mission Control UI)                     Next.js server (Node runtime)
 ───────────────────────────                      ─────────────────────────────────────────────
 Launch Race ──POST /api/race──────────────────▶  runRace()
                                                   ├─ sandbox: run ORIGINAL code → real baseline failure
   ◀── SSE: race:start (baseline + 5 lanes) ──────┤
                                                   ├─ 5 lanes in parallel on Fireworks (OpenAI-compatible stream)
   ◀── SSE: lane:token  (live tokens, tok/s) ─────┤    Surgical · Structural · Defensive · Rewrite · Contrarian
                                                   │    each returns the FULL fixed file + "// HYPOTHESIS:"
   ◀── SSE: lane:testing (code + diff) ───────────┤
                                                   ├─ sandbox per lane: /tmp/tachyon-sandbox-*/solution{,.test}.ts
   ◀── SSE: lane:result (PASS/FAIL, isWinner) ────┤    tsx --test · shell:false · 8s SIGKILL · rm -rf in finally
                                                   │
                                                   ├─ no lane passed? → Tier 2 escalation
   ◀── SSE: escalation:start/token/result ────────┤    Claude (Anthropic SDK) → OpenAI → Fireworks reasoning fallback
                                                   │    gets all 5 failed diffs + real traces; patch re-verified in sandbox
   ◀── SSE: race:complete (TTGP, speedup) ────────┘
 Diff modal → Apply & Re-verify ──POST /api/verify──▶ fresh sandbox run of the patched file
```

| Lane | Strategy | Temp |
|---|---|---|
| Surgical | Minimal 1–5 line fix aimed at the exact failing assertion | 0.2 |
| Structural | Repairs the underlying state / invariant flaw | 0.4 |
| Defensive | Boundaries, async races, precision, guards | 0.4 |
| Rewrite | Reimplements the logic from first principles | 0.6 |
| Contrarian | Distrusts the obvious trace; side effects, off-by-ones | 0.7 |

### Telemetry, measured for real
- **Aggregate speed:** total tokens across all lanes ÷ the longest lane's generation time. While a race runs, the live figure is the sum of the streaming lanes' decode speeds. Token counts become the provider's exact `usage` counts when each stream ends.
- **TTGP (Time to First Green Patch):** from lane launch to the first lane whose patch passes the real tests.
- **Speedup vs sequential:** the sum of every lane's time (generation + test) ÷ the parallel wall time.

## Setup (2 minutes)

Requires Node 22+ (developed on Node 26).

```bash
npm install
cp .env.example .env.local     # then edit .env.local:
#   FIREWORKS_API_KEY=...          required: the 5 fast lanes
#   FIREWORKS_FAST_MODEL=...       a fast model id from your Fireworks model library
#   ANTHROPIC_API_KEY=...          optional: Tier 2 via Claude
#   CLOSED_ESCALATION_MODEL=claude-opus-5-5
npm run dev                     # http://localhost:3000  (landing) → Launch App → /app
```

Get keys here: Fireworks: https://app.fireworks.ai/settings/users/api-keys · Claude: https://platform.claude.com/settings/keys · Fireworks models: https://fireworks.ai/models

Without `FIREWORKS_API_KEY` the app still loads. It shows a setup banner, and the baseline test runs still work. If no closed-model key is set, Tier 2 falls back to `FIREWORKS_ESCALATION_MODEL` and says so on its badge.

## Using it

1. Pick a scenario: **Rate Limiter**, **Ledger**, **LRU Cache**, **DAG Scheduler**, or **Custom Code** (paste any TS module plus a `node:test` suite that imports from `./solution`).
2. The baseline bar shows the real failing tests before anything races.
3. Press **Launch Race** (`⌘↵`) and watch the 5 lanes stream, then test.
4. Open the winner's **Diff**. **Apply & Re-verify in Sandbox** writes the patch into the workbench and re-runs the suite. **Download .patch** exports a unified diff.
5. Turn on **Force Tier 2** to run escalation even when a fast lane wins. Lane results are never altered.

## Preloaded scenarios

Each scenario is a realistic module of about 60–90 lines with 5–6 tests, and each fails out of the box.

| Scenario | What breaks |
|---|---|
| Async token-bucket rate limiter | TOCTOU race under `Promise.all` bursts, a stale refill timestamp, no capacity cap, impossible requests silently denied |
| Multi-currency ledger | IEEE-754 penny loss on splits, remainders dumped on the last party, FX conversion mutates input, float drift in balances |
| TTL + LRU cache | cache stampede, failures cached forever, live entries evicted before expired ones, `get()` doesn't refresh recency |
| DAG task scheduler | priority order lost for newly-ready tasks, cycles in disconnected components missed, failures don't cancel downstream tasks |

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run verify:scenarios` | Proves every scenario fails in the real sandbox, every reference fix passes, and the sandbox's safety guarantees hold (timeout kill, no secrets in the sandbox env, temp-dir cleanup) |
| `npm run race:smoke` | Tests race orchestration with **scripted model output** and the real sandbox: winner detection, malformed output, API errors, escalation, forced escalation |
| `npm run race:live -- [scenarioId] [--force-escalation]` | A real race in the terminal using the keys in `.env.local` |

Reference fixes in `scripts/reference/` exist only so `verify:scenarios` can prove each test suite is satisfiable. The app and the lanes never see them.

## Project layout

```text
src/app/page.tsx               landing page (Launch App, API-key links, live key status)
src/app/app/page.tsx           the race workbench: scenarios + key status → <Workbench/>
src/app/api/race/route.ts      POST → SSE race stream
src/app/api/scenarios/route.ts GET  → scenarios + config status
src/app/api/verify/route.ts    POST → one sandbox run (baseline preview, Apply & Re-verify)
src/lib/sandbox.ts             isolated temp-dir test runner
src/lib/racer.ts               5-lane orchestrator, prompts, patch extraction, escalation
src/lib/lanes.ts               lane strategies (client-safe)
src/lib/fireworks.ts           Fireworks streaming + TokenMeter telemetry
src/lib/escalation.ts          Tier 2: Anthropic → OpenAI → Fireworks fallback
src/lib/raceState.ts           pure reducer: SSE events → UI state
src/lib/scenarios.ts           4 preloaded buggy modules + real failing tests
src/components/landing/*       landing-page race schematic
src/components/*               TelemetryBar, ScenarioPicker, RaceTrack, LaneCard,
                               EscalationBanner, DiffModal, BaselineBar, SourcePanel
```

## Sandbox safety

- Each run gets a unique temp directory, and only two fixed filenames are ever written (`solution.ts`, `solution.test.ts`).
- Tests run with `spawn(process.execPath, [tsx, "--test", …], { shell: false })` in a minimal environment, so API keys never reach candidate code.
- The process runs in its own process group, and the whole group is SIGKILLed after 8 seconds.
- The temp directory is removed in `finally`. Inputs are capped at 100k characters.
- This is process isolation, not a VM. Run Tachyon locally or on a host you trust with LLM-generated code.
