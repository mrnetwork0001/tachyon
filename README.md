# Tachyon — Live Speculative Patch Racer

**5 parallel AI patches race against a real test sandbox. The first verified green patch wins.**

When a test suite fails, Tachyon sends the failing code, the tests, and the real failure output to **5 parallel lanes** spread across **4 Fireworks ultra-fast open-weight models**. Each lane follows a different debugging strategy. Every candidate patch runs against the real test suite in an isolated sandbox. The first one that passes wins, and you can review and apply it with one click.

If all 5 fast lanes fail, Tachyon escalates to **Tier 2**. A closed frontier model (Claude or GPT) receives all 5 failed diffs and their real sandbox traces and writes a deeper fix. That patch is verified in the sandbox too.

Every `PASSED` / `FAILED` badge comes from actually running the tests. Nothing is simulated.

## How it works

```text
 Browser (editor-style workspace at /app)        Next.js server (Node runtime)
 ─────────────────────────────────────────       ─────────────────────────────────────────────
 Run race ──POST /api/race─────────────────────▶  runRace()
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
   ◀── SSE: escalation:start/token/result ────────┤    Claude (Anthropic SDK) → OpenAI → Fireworks fallback
                                                   │    gets all 5 failed diffs + real traces; patch re-verified in sandbox
   ◀── SSE: race:complete (TTGP, speedup) ────────┘
 Review & apply ──POST /api/verify─────────────────▶ fresh sandbox run of the patched file
```

| Lane | Strategy | Model (default) | Temp |
|---|---|---|---|
| Surgical | Minimal 1–5 line fix aimed at the exact failing assertion | DeepSeek V4.1 Flash 1214 (ultra-fast) | 0.2 |
| Structural | Repairs the underlying state / invariant flaw | Kimi K3.1 Pro (ultra-fast) | 0.4 |
| Defensive | Boundaries, async races, precision, guards | DeepSeek V4.1 Flash 1017 (ultra-fast) | 0.4 |
| Rewrite | Reimplements the logic from first principles | GLM 5.3 Flash (fast) | 0.6 |
| Contrarian | Distrusts the obvious trace; side effects, off-by-ones | DeepSeek V4.1 Flash 1214 (ultra-fast) | 0.7 |

Override any lane with `FIREWORKS_LANE_MODELS="surgical=<model id>,rewrite=<model id>"`.

## Features

- **5 strategies × 4 models.** Each lane pairs a debugging strategy with a different Fireworks open-weight model; the race panel shows the model on every lane.
- **Stop on first green.** Optional: the moment one patch passes the real tests, lanes still writing are cancelled. The panel shows how many lanes stopped and an estimate of the tokens saved.
- **Flake check.** *Apply & Re-verify ×3* runs the patched file in three fresh sandboxes and reports 3/3 (or which run failed), so a lucky pass is not mistaken for a fix.
- **Cost meter (estimate).** Prompt and completion tokens from the provider's usage data are priced at Fireworks list prices and compared with the same tokens on one frontier-model run.
- **Race report.** One click downloads a Markdown report: baseline output, every lane's model, hypothesis, timings, test result, diff, and the measured vs estimated figures.
- **Shareable replay.** Copies a `/replay#r=…` link. The whole race is compressed into the link itself (nothing is uploaded), and anyone opening it watches the race replay event by event, then the diffs.
- **Patch duel.** Pick any two lanes' patches and run both against the same tests in fresh sandboxes, side by side.
- **Race history.** Finished races are kept in the browser with a TTGP trend line.
- **Rate limits.** Per-IP limits on `/api/race` (10 races / 10 min) and `/api/verify` (240 runs / min) protect a public deployment's credits. Set `RATE_LIMIT_DISABLED=1` locally to turn them off.

### Telemetry: measured vs estimated

| Figure | How it is computed | Status |
|---|---|---|
| Lane duration | Wall time from lane launch to that lane's sandbox verdict (generation + test run) | **Measured** |
| Live tok/s | Sum of the streaming lanes' decode speed, updated as tokens arrive | **Measured** |
| Aggregate tok/s | Total tokens across all lanes ÷ the longest lane's generation time. Token counts are the provider's exact `usage` counts once a stream ends | **Measured** |
| TTGP (Time to First Green Patch) | From lane launch to the first lane whose patch passes the real tests | **Measured** |
| Sequential time | Sum of every lane's own duration (`generation + test`) | **Estimate** of running the same 5 lanes one after another |
| Speedup | Sequential estimate ÷ parallel wall time | **Estimate**, derived from the two rows above. Shown as "vs sequential (est.)" |
| Cost / frontier comparison | Provider token counts × Fireworks list prices (Dec 2026) vs the same tokens at frontier list prices | **Estimate**, not an invoice |
| Tokens saved by stop-on-first-green | Average tokens of finished lanes × lanes stopped | **Estimate** |

## Measured results

Run on 2026-12-18 with `npm run race:live` on all four scenarios. Fast lanes: `accounts/fireworks/routers/deepseek-v4p1-flash-1214-ultrafast` (`reasoning_effort: low`). Numbers vary from run to run.

| Scenario | Baseline | Lanes passing | TTGP | Aggregate tok/s | Speedup vs sequential (est.) |
|---|---|---|---|---|---|
| Token-bucket rate limiter | 1/6 | 5/5 | 1.29 s | 2,472 | 3.2× |
| Multi-currency ledger | 0/5 | 5/5 | 3.36 s | 3,276 | 3.7× |
| TTL + LRU cache | 1/5 | 5/5 | 1.88 s | 2,389 | 2.5× |
| DAG scheduler | 2/5 | 5/5 | 1.47 s | 4,135 | 4.4× |

That is 20 of 20 lanes passing. Earlier runs measured TTGP between 1.5 s and 2.6 s and aggregate speeds between 2,500 and 4,400 tok/s. Forced Tier 2 escalation with `kimi-k3p1-pro-ultrafast` passed 6/6 tests in 13.7 s.

## Setup (2 minutes)

Requires Node 22+ (developed on Node 26).

```bash
npm install
cp .env.example .env.local     # then edit .env.local:
#   FIREWORKS_API_KEY=...        required: the 5 fast lanes (starts with fw_)
#   FIREWORKS_FAST_MODEL=...     optional: defaults to deepseek-v4p1-flash-1214-ultrafast
#   ANTHROPIC_API_KEY=...        optional: Tier 2 via Claude
npm run dev                     # http://localhost:3000  (landing) → Launch App → /app
# port busy?  npm run dev -- -p 3001
```

Defaults when the optional variables are unset:

| Variable | Default |
|---|---|
| `FIREWORKS_FAST_MODEL` | `accounts/fireworks/routers/deepseek-v4p1-flash-1214-ultrafast` (fallback for any lane without its own model) |
| `FIREWORKS_LANE_MODELS` | per-lane defaults in the table above |
| `FIREWORKS_ESCALATION_MODEL` (Tier 2 fallback with no closed key) | `accounts/fireworks/routers/kimi-k3p1-pro-ultrafast` |
| `CLOSED_ESCALATION_MODEL` (when `ANTHROPIC_API_KEY` is set) | `claude-opus-5-5` |
| `LANE_REASONING_EFFORT` | `low` (also accepts `none`, `medium`, `high`; any other value omits the parameter) |

Get keys here: Fireworks: https://app.fireworks.ai/settings/users/api-keys · Claude: https://platform.claude.com/settings/keys · Fireworks models: https://fireworks.ai/models

Without `FIREWORKS_API_KEY` the app still loads. It shows a setup notice, and the baseline test runs still work. If no closed-model key is set, Tier 2 falls back to `FIREWORKS_ESCALATION_MODEL` and says so on its badge. Model `auto` (Nexus Auto) needs a Nexus sign-in and returns 403 with a plain Fireworks platform key, so the defaults use the ultra-fast router models instead.

## Using it

`/` is the landing page. **Launch App** opens the workspace at `/app`, laid out like an editor:

- **Sidebar (Bugs / Your code):** the 4 preloaded bugs, each with its filename and how many tests currently pass, plus `custom.ts` to paste your own module and `node:test` suite. Collapse it with the toolbar button or `⌘B` / `Ctrl+B`; the choice is remembered.
- **Editor:** tabs for the buggy source, the tests, and the live candidate patch while a lane streams. The source file can be edited; the sandbox output panel below always shows the real test run.
- **Race panel (right):** first green patch, aggregate tok/s, speedup vs sequential (est.), and the 5 lanes on a shared time bar (cyan = generation, grey = test run). Click a lane to watch its patch. The **Also run Tier 2** checkbox runs escalation even if a fast lane wins; lane results are never altered.
- **Run race** (`⌘↵`) starts the baseline and all 5 lanes. **Stop** cancels.
- **Review & apply** on the winning patch opens a unified or side-by-side diff. **Apply & re-verify in sandbox** writes the patch into the editor, re-runs the suite for real, and closes the dialog once it passes. **Download .patch** exports a unified diff.
- **On phones** (under 768px) the same workspace switches to a bottom tab bar: Bugs, Code, Race, Output. The race panel opens automatically when a race starts and the winning patch opens when one passes.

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
| `npm run dev` / `build` / `start` | Next.js (`dev -- -p 3001` to change the port) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run verify:scenarios` | Proves every scenario fails in the real sandbox, every reference fix passes, and the sandbox's safety guarantees hold (timeout kill, no secrets in the sandbox env, temp-dir cleanup) |
| `npm run race:smoke` | Tests race orchestration with **scripted model output** and the real sandbox: winner detection, malformed output, API errors, escalation, forced escalation |
| `npm run race:live -- [scenarioId] [--force-escalation] [--stop-on-green]` | A real race in the terminal using the keys in `.env.local` |

Reference fixes in `scripts/reference/` exist only so `verify:scenarios` can prove each test suite is satisfiable. The app and the lanes never see them.

## Project layout

```text
src/app/page.tsx               landing page (Launch App, how it works, setup, live key status)
src/app/app/page.tsx           loads scenarios + key status → <Workbench/>
src/app/api/race/route.ts      POST → SSE race stream
src/app/api/scenarios/route.ts GET  → scenarios + config status
src/app/api/verify/route.ts    POST → sandbox run(s): baseline preview, flake check (runs: 3), duels
src/app/replay/page.tsx        read-only replay of a race encoded in the URL hash
src/lib/sandbox.ts             isolated temp-dir test runner
src/lib/racer.ts               5-lane orchestrator, prompts, patch extraction, escalation
src/lib/lanes.ts               lane strategies (client-safe)
src/lib/fireworks.ts           Fireworks streaming + TokenMeter telemetry
src/lib/escalation.ts          Tier 2: Anthropic → OpenAI → Fireworks fallback
src/lib/raceState.ts           pure reducer: SSE events → UI state
src/lib/scenarios.ts           4 preloaded buggy modules + real failing tests
src/lib/pricing.ts             Fireworks list prices → cost estimates
src/lib/report.ts              Markdown race report
src/lib/replay.ts              compress / decompress a race into a link
src/lib/history.ts             browser race history
src/lib/rateLimit.ts           per-IP rate limits for the API routes
src/components/Workbench.tsx   editor workspace: sidebar, tabs, output, race panel, phone tabs
src/components/ide/*           Explorer, CodeView/CodeEditor, DiffView, RacePanel
src/components/DiffModal.tsx   unified / side-by-side diff, Apply & re-verify ×3, .patch export
src/components/DuelModal.tsx   two patches, same tests, side by side
src/components/landing/*       landing-page race schematic
```

## Sandbox safety

- Each run gets a unique temp directory, and only two fixed filenames are ever written (`solution.ts`, `solution.test.ts`).
- Tests run with `spawn(process.execPath, [tsx, "--test", …], { shell: false })` in a minimal environment, so API keys never reach candidate code.
- The process runs in its own process group, and the whole group is SIGKILLed after 8 seconds.
- The temp directory is removed in `finally`. Inputs are capped at 100k characters.
- This is process isolation, not a VM. Run Tachyon locally or on a host you trust with LLM-generated code.

## Limits a judge should know

- **Real execution, not a sandbox VM.** Each patch runs in its own process group, temp directory and minimal environment with an 8-second kill, but it is process isolation on the host, not a container or VM. Run Tachyon locally or on a host you trust with LLM-generated code.
- **TypeScript and `node:test` only.** The sandbox runs a `node:test` suite written in TypeScript (through tsx). Other languages and test frameworks are not supported.
- **Model output varies.** Results change from run to run. A lane can fail by producing no code block, by timing out, or by a provider error (for example a low account balance). Those failures are reported as that lane's real result, never hidden.
- **Estimates are estimates.** Speedup, USD cost, the frontier comparison and "tokens saved" by stop-on-first-green are computed estimates, labelled "(est.)". They are not invoices.
- **Tier 2 without a closed key** is a stronger Fireworks open-weight model (Kimi K3.1 Pro), clearly labelled as a fallback, not a closed frontier model.
- **Live tok/s during a stream** counts streamed chunks until the provider's exact usage count arrives at the end of the stream; final token totals are the provider's numbers.
- **Rate limits are best-effort.** Counters live in memory per server instance. On a serverless host (Vercel) each warm instance has its own counters, so the limits are not a global quota.
- **Race history** lives in the browser's localStorage; it is not synced or stored on a server.
- **Replay links** carry the whole race inside the URL fragment (compressed). Nothing is uploaded. Very long races make long links; the replay needs a browser with `CompressionStream`.
- **The landing page race log** is an illustrative animation of a sample race. The measured figures on the landing page are real results from the dated run shown; they are not live.
- **Deployment.** The app needs a Node runtime that can spawn child processes (a VPS, Docker, or Vercel's Node functions with the included file tracing). It is not a static export.

## Third-party work and credits

Everything in `src/` and `scripts/` was written during the build period (first commit 2026-12-18). Third-party building blocks:

- **Next.js 15**, **React 19**, **Tailwind CSS v4** — application framework and styling.
- **Fireworks AI inference API** — all lane and fallback-escalation model calls, through the `openai` SDK pointed at the Fireworks endpoint.
- **Anthropic SDK** — optional Tier 2 Claude escalation when `ANTHROPIC_API_KEY` is set.
- **`diff`** — unified and side-by-side patch rendering.
- **Geist, JetBrains Mono and Instrument Serif** — fonts via `next/font`.
- **Node.js `node:test` and `tsx`** — the real test runner inside the sandbox.
- The icon set (`src/components/icons.tsx`), the Tachyon mark, the scenarios and the reference fixes are original to this project. `lucide-react` was used early on and removed.

## AI assistance disclosure

Tachyon was built for the Fireworks Ultra-fast Buildathon. In line with the submission rules:

- **Code and design:** written with an AI coding agent, Claude Code (Anthropic), with the human builder directing the product decisions, testing the app in the browser, and approving each change. Part of the build was done with Claude Code routed through **Fireworks Nexus** (`nexus claude on`, model `auto`), which routes the coding agent to Fireworks models; those sessions are what the Nexus Analytics screenshots cover. Code written before Nexus was connected was produced by Claude Code without Nexus routing.
- **Runtime models:** the app itself calls Fireworks directly with a Fireworks API key. Fast lanes use `deepseek-v4p1-flash-1214-ultrafast`; the Tier 2 fallback uses `kimi-k3p1-pro-ultrafast`. Tier 2 can use Claude through `ANTHROPIC_API_KEY` if one is configured; the measured results above were produced without a closed-model key.
- **Results:** the measured table above comes from real runs of `npm run race:live` against the real sandbox. Estimated figures (sequential time, speedup) are labelled as estimates wherever they appear.
