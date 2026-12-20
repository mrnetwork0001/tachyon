# Tachyon — Live Speculative Patch Racer

[![Fireworks Ultra-fast Buildathon · Indie track](https://img.shields.io/badge/Fireworks%20Ultra--fast%20Buildathon-Indie%20track-22D3EE)](https://ultra-fast-buildathon.fireworks.ai/)
[![CI](https://github.com/mrnetwork0001/tachyon/actions/workflows/ci.yml/badge.svg)](https://github.com/mrnetwork0001/tachyon/actions/workflows/ci.yml)
[![Keyless checks 34/34](https://img.shields.io/badge/keyless%20checks-34%2F34%20pass-10B981)](#check-it-yourself-in-90-seconds)
[![Lanes passed 20/20](https://img.shields.io/badge/lanes%20passed-20%2F20%20real%20sandbox%20verdicts-10B981)](#measured)
[![First green patch 1.29 s](https://img.shields.io/badge/first%20green%20patch-1.29%20s%20fastest-22D3EE)](#measured)
[![Sandbox 8 s SIGKILL](https://img.shields.io/badge/sandbox-8%20s%20SIGKILL-F59E0B)](#sandbox-safety)
[![Live on Vercel](https://img.shields.io/badge/live-ontachyon.vercel.app-1E2538)](https://ontachyon.vercel.app)

**Tachyon races five speculative patches on four Fireworks ultra-fast open-weight models against a real test sandbox, and the first one that actually passes wins — in 1.29 s on the fastest measured bug.**

A failing test suite is slow to fix because you try one fix at a time and only find out it is wrong after you run the tests. On 2026-12-18, across four real TypeScript bugs, Tachyon ran 20 lane attempts and **20 of 20 produced a patch that passed the real test suite**; the first verified green patch landed between **1.29 s and 3.36 s** ([evidence](docs/evidence/race-live-2026-12-18.json)). Every `PASSED` / `FAILED` badge comes from executing the tests with `node:test` in a fresh isolated sandbox. Nothing is simulated in the app.

> **What it means for the developer.** You paste a failing module and its test file (or pick one of the four shipped bugs) and press **Run race**. Five lanes — Surgical, Structural, Defensive, Rewrite, Contrarian — each write a complete fix on their own Fireworks model. Each patch is written to a fresh temp directory and run against the real suite with an 8-second kill switch. The first patch that passes is flagged **winner**; you open its diff, press **Apply & Re-verify ×3**, and Tachyon runs the patched file in three more fresh sandboxes to prove the fix is stable, not lucky. If all five fail, every failed diff and its real sandbox trace go to Tier 2 escalation. You end up with a verified patch and the test output that proves it.

## Links

**Source code** (this repo) · **Try it locally in 2 minutes** ([Setup](#run-it-yourself)) · **Check every number** ([90-second checks](#check-it-yourself-in-90-seconds)) · **For judges** ([mapped to the criteria](#for-the-judges)) · **Live deployment:** https://ontachyon.vercel.app

| | |
|---|---|
| **Use it now** | `npm install && npm run dev` → http://localhost:3000/app (or the live deployment above) |
| **For judges** | [For the judges](#for-the-judges) · [Measured](#measured) · [What is real and what is not](#what-is-real-and-what-is-not) |
| **Check every number** | [Check it yourself in 90 seconds](#check-it-yourself-in-90-seconds) · [`docs/evidence/`](docs/evidence/) |
| **Built for** | Fireworks Ultra-fast Buildathon · Indie track · Nexus Auto |
| **Demo video** | Recorded in the Fireworks dashboard recorder with a human speaker and submitted on 2026-12-20 (the rules prohibit AI voiceovers; the recording is human narration only) |

![Tachyon landing page](docs/images/landing.png)

## What only Tachyon does

- **Five debugging strategies race on four different Fireworks models at once.** Surgical on DeepSeek V4.1 Flash 1214, Structural on Kimi K3.1 Pro, Defensive on DeepSeek V4.1 Flash 1017, Rewrite on GLM 5.3 Flash, Contrarian on DeepSeek V4.1 Flash 1214 ([`DEFAULT_LANE_MODELS`](src/lib/lanes.ts)). **(5 strategies, 4 models, 20/20 lanes passed in the 2026-12-18 run)**
- **The test suite decides, not a model's opinion.** Each lane's full-file patch is written to a unique temp directory and executed with the real `node:test` suite; only exit 0 with zero failures counts as a pass ([`runSandbox`](src/lib/sandbox.ts)). **(20 real sandbox verdicts in the live run; 13/13 keyless sandbox proofs pass)**
- **Stop on first green.** The moment one patch passes, lanes that are still streaming are aborted, so you stop paying for lanes you no longer need. **(Scripted test: 4 slower lanes stopped, ≈612 tokens saved estimate; real abort path in [`runRace`](src/lib/racer.ts))**
- **A flake check before you trust a patch.** *Apply & Re-verify ×3* runs the patched file in three fresh sandboxes and reports 3/3 with each run's time; a lucky pass is shown as flaky, not green. **(3/3 fresh runs on the rate-limiter fix, 187 / 132 / 129 ms)**
- **Escalation carries the real evidence.** When all five fail, Tier 2 receives every failed diff and its real sandbox output, and its patch is verified in the sandbox too ([`escalationPrompt`](src/lib/racer.ts), [`resolveEscalation`](src/lib/escalation.ts)). **(Forced escalation on the Kimi fallback: 6/6 tests, 13.7 s)**
- **The whole race fits in a link.** `/replay#r=…` compresses the recorded event stream into the URL fragment — nothing is uploaded — and replays the race event by event ([`encodeReplay`](src/lib/replay.ts)). **(103 KB of test events → ~3 KB link code)**
- **Cost, report, duel, history.** Provider token counts priced at Fireworks list prices next to one frontier run; a one-click Markdown report; any two patches run side by side in fresh sandboxes; finished races kept in the browser with a TTGP trend. **(token-bucket: est. $0.05 vs $0.60 on one frontier run, 2026-12-19)**

## Measured

Produced by `npm run race:live` (real Fireworks streams, real sandbox) and the keyless scripts in [`scripts/evidence/`](scripts/evidence/). Raw numbers: [`docs/evidence/race-live-2026-12-18.json`](docs/evidence/race-live-2026-12-18.json), [`race-live-2026-12-19-heterogeneous.json`](docs/evidence/race-live-2026-12-19-heterogeneous.json), [`verify-scenarios-2026-12-19.txt`](docs/evidence/verify-scenarios-2026-12-19.txt), [`race-smoke-2026-12-19.txt`](docs/evidence/race-smoke-2026-12-19.txt), [`check-live-localhost-2026-12-19.txt`](docs/evidence/check-live-localhost-2026-12-19.txt), [`race-live-2026-12-19-stop-on-green.txt`](docs/evidence/race-live-2026-12-19-stop-on-green.txt), [`race-report-2026-12-19-token-bucket.md`](docs/evidence/race-report-2026-12-19-token-bucket.md), [`race-live-2026-12-19-vercel.txt`](docs/evidence/race-live-2026-12-19-vercel.txt), [`check-live-ontachyon-2026-12-19.txt`](docs/evidence/check-live-ontachyon-2026-12-19.txt), [`race-live-2026-12-20-vercel.txt`](docs/evidence/race-live-2026-12-20-vercel.txt). **Read on 2026-12-18, 2026-12-19 and 2026-12-20.** Live runs only; the scripted-model stub is used only in `race:smoke` and is never counted here.

| What | Measured |
|---|---|
| Live races on 2026-12-18 (all lanes on DeepSeek V4.1 Flash 1214 ultrafast) | **4 races · 20 lanes · 20/20 patches passed the real suite** |
| First green patch (TTGP), per bug | **1.29 s** token-bucket · **3.36 s** ledger · **1.88 s** LRU cache · **1.47 s** DAG scheduler |
| Aggregate speed across lanes | **2,389 – 4,135 tok/s** |
| Speedup vs sequential (estimate) | **2.5× – 4.4×** (sum of lane times ÷ measured parallel wall time) |
| Baseline before racing | token-bucket 1/6 · ledger 0/5 · LRU 1/5 · DAG 2/5 tests passing |
| Heterogeneous run on 2026-12-19 (5 strategies on 4 models) | **16/20 lanes passed**; 4 lanes failed with HTTP 402 "account balance is running low" and are recorded as failures, not hidden. Winners still landed in **1.49 – 2.51 s** |
| Estimated cost, token-bucket race | **$0.05** vs **$0.60** for the same tokens on one frontier run (estimate, list prices) |
| Forced Tier 2 escalation on the Kimi K3.1 Pro fallback | **6/6 tests passed in 13.7 s** |
| Live browser race with **Stop on first green**, 2026-12-19 (after top-up) | Winner **L1 Surgical 6/6 in 1.34 s**; **3 lanes stopped** (Structural, Defensive, Rewrite), Contrarian finished 6/6 at 1.46 s; ≈**3,284 tokens saved** (est.); est. cost **$0.0038** vs **$0.21** frontier (est.) — [report](docs/evidence/race-report-2026-12-19-token-bucket.md) |
| **Hosted races on Vercel, 2026-12-20** (stop-on-first-green) | Ledger: L1 Surgical **5/5 in 2.17 s**, 4 lanes stopped, est. $0.0051. LRU cache: L1 Surgical **5/5 in 1.72 s**, 3 lanes stopped (L4 Rewrite finished 5/5 at 1.91 s), est. $0.0040 |
| **External testers** (7 people, 2026-12-19/20) | Chrome desktop, Safari MacBook, Firefox Windows, Edge Windows, Safari iPhone, Chrome Android. Dora Nzube reported a real win: L1 Surgical, `rate-limiter.ts` **6/6 in 1.22 s**. All quotes and the fixes they led to are in [Traction and tester feedback](#traction-and-tester-feedback) |
| **Hosted race on Vercel** (https://ontachyon.vercel.app, 2026-12-19, stop-on-first-green) | Winner **L5 Contrarian 6/6 in 1.63 s**; **2 lanes stopped**; aggregate 1,896 tok/s; est. cost **$0.0053** vs **$0.31** frontier (est.) |
| **Flake check ×3** on that winning patch (browser) | **3/3 fresh sandbox runs green** — 0.17 s · 0.15 s · 0.15 s; dialog closed itself; output panel showed "patched file · re-verified, 6/6 passing" |
| **Patch duel** L1 Surgical vs L5 Contrarian (browser) | **Both patches passed 6/6 in 0.18 s** in fresh sandboxes |
| **Replay link** from that race (browser) | 9,817-character `/replay#r=…` link; opened and replayed: "L1 Surgical won in 1.34 s", winner diff shown |
| Race history (browser) | 2 races kept locally with a TTGP trend (1.34 s, 1.47 s) |
| Keyless sandbox proof (`verify:scenarios`) | **13/13 checks pass** — every shipped bug fails, every reference fix passes, infinite loop killed at 8,003 ms, keys invisible inside the sandbox, temp dirs cleaned |
| Keyless race orchestration (`race:smoke`) | **21/21 checks pass** — winner detection, malformed output, API error, escalation, forced escalation, stop-on-first-green |
| Live HTTP checks, local instance | **7/7 pass** — pages 200, 4 scenarios listed, sandbox PASS on correct code (1/1, tsx, 109 ms), FAIL on wrong code (0/1, 119 ms) |
| **Nexus Analytics → Usage, last 7 days UTC** (captured 2026-12-20) | **679.50M tokens** routed through Nexus Auto during the build (bars on Dec 18, 19 and 20). Largest series `deepseek-v4p1-flash-1214`; other series in the legend: `glm-5p3-flash`, `deepseek-v4p1-flash-1017`, `kimi-k3p1-pro`, `glm-5p3`, plus small closed-model series (`claude-opus-5-5`, `claude-sonnet-5`, `claude-fable-5-2`) |
| **Nexus Analytics → Savings, last 7 days UTC** (captured 2026-12-20, vs Claude Opus 5.5) | **$268 saved**, **$9** spend vs **$277** estimated all-Opus baseline (**96.7%**), **93%** cache hit rate |

What is **measured**: lane durations, token counts (provider `usage`), aggregate tok/s, TTGP, and every PASS/FAIL. What is an **estimate** (labelled "(est.)" everywhere): sequential time, speedup, USD cost, frontier comparison, tokens saved by stop-on-first-green.

## Every Fireworks feature it uses

| Fireworks feature | What Tachyon does with it | Where in the code |
|---|---|---|
| Streaming chat completions (OpenAI-compatible SSE) | Five lanes stream tokens live; each chunk updates tok/s and the UI | `streamOpenAICompatible`, `streamFireworks` in [`fireworks.ts`](src/lib/fireworks.ts) |
| `stream_options.include_usage` | Provider's exact prompt, completion and cached token counts replace the live chunk count at stream end | `TokenMeter` in [`fireworks.ts`](src/lib/fireworks.ts) |
| `reasoning_effort` | Lane reasoning is capped at `low` so thinking models emit the patch instead of spending the budget thinking | `laneReasoningEffort` in [`racer.ts`](src/lib/racer.ts) |
| Ultra-fast router models | Four open-weight routers: DeepSeek V4.1 Flash 1214 / 1017, Kimi K3.1 Pro, GLM 5.3 Flash | `DEFAULT_LANE_MODELS`, `laneModelsFromEnv` in [`lanes.ts`](src/lib/lanes.ts) |
| Prompt-cache accounting (`prompt_tokens_details.cached_tokens`) | Cached input tokens priced separately in the cost estimate | `modelCostUsd`, `costUsd` in [`pricing.ts`](src/lib/pricing.ts) |
| Fireworks fallback for Tier 2 | When no closed-model key is set, Kimi K3.1 Pro receives the failed lanes and its patch is re-verified | `resolveEscalation`, `describeEscalation` in [`escalation.ts`](src/lib/escalation.ts) |
| Fireworks API key handling | Key read server-side only; never passed into the sandbox environment | `getFireworksConfig`, `readApiKey` in [`fireworks.ts`](src/lib/fireworks.ts) |
| Fireworks Nexus (build time) | Claude Code routed through Nexus Auto (open weights) for the Nexus-routed part of the build — see [AI assistance disclosure](#ai-assistance-disclosure) | Session evidence: Nexus Analytics → Usage and Savings screenshots in the private submission |

## Check it yourself in 90 seconds

1. **Run the real thing.** Open http://localhost:3001/app (or the live URL), pick a bug, press **Run race**. Five lanes stream; each goes to the sandbox; the first green one is flagged winner. No sign-up.
2. **Re-run the sandbox proof with no keys.** `node scripts/evidence/verify.mjs` — needs Node 22+ and `npm ci`, no API keys. It re-executes `verify:scenarios` and `race:smoke` and prints `13 checks passed` and `21 checks passed`.
3. **Re-run the live HTTP checks with no keys.** `node scripts/evidence/check-live.mjs https://ontachyon.vercel.app` — checks the pages, the scenario list, and posts a correct and a wrong patch to `/api/verify` to see the real sandbox return PASS and FAIL.

CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs typecheck, lint, the production build, `verify:scenarios` and `race:smoke` on every push.

## For the judges

Indie track criteria as published on the event page: **Nexus usage (required), originality, ambition, works end to end.** The kickoff slides add the Indie weights: user value 40, technical execution 30, presentation and demo 25, documentation 5.

| Judged on | Where to see it |
|---|---|
| **Nexus usage** (required) | [AI assistance disclosure](#ai-assistance-disclosure) says exactly what ran through Nexus Auto; the private submission carries the account ID `mrnetwork0001-nymx42`, the Usage and Savings screenshots, and the note on the Nexus-routed tasks |
| **Originality** | [What only Tachyon does](#what-only-tachyon-does): strategies × models racing, real-execution verdicts, stop on first green, flake check ×3, replay-in-a-link |
| **Ambition** | [How it works](#how-it-works) and [The five lanes](#the-five-lanes): parallel streaming, per-patch sandboxing, evidence-carrying escalation, cost accounting |
| **Works end to end** | [Measured](#measured), [Check it yourself in 90 seconds](#check-it-yourself-in-90-seconds), and the live app |
| **User value (40)** | The [hook](#tachyon--live-speculative-patch-racer) and the developer scenario above; four real failing TypeScript bugs ship in the app |
| **Technical execution (30)** | [Measured](#measured) table, [Fireworks feature table](#every-fireworks-feature-it-uses), [Sandbox safety](#sandbox-safety), CI green |
| **Presentation and demo (25)** | Landing page at `/`, the workspace at `/app` ([screenshots](#what-it-does)), the demo video on the submission dashboard |
| **Documentation (5)** | This README, [Limits a judge should know](#limits-a-judge-should-know), [What is real and what is not](#what-is-real-and-what-is-not), [`docs/evidence/`](docs/evidence/) |

## Status

| | |
|---|---|
| ✅ **Submitted** | Fireworks Ultra-fast Buildathon dashboard, **2026-12-20 13:33 UTC** (submission ID `247fb696-74c5-4db6-afc8-e19efdd6256a`; entry locked) |
| ✅ Five lanes on four Fireworks ultra-fast open-weight models, streaming | Live |
| ✅ Real sandbox verdicts (`node:test` via tsx, 8 s kill, cleanup) | Live; 20/20 lanes passed on 2026-12-18 |
| ✅ Tier 2 escalation with failed diffs and real traces | Live; tested on the Kimi fallback (6/6) |
| ✅ Stop on first green, flake check ×3, cost meter, race report, replay link, patch duel, history | **Verified live in the browser on 2026-12-19** with a real race (see [Measured](#measured) and the screenshots below) |
| ✅ Custom bug tab, baseline preview, apply & re-verify | Live |
| ✅ CI: typecheck, lint, build, keyless sandbox proof | Green on `main` (run 50490071465); badge renders for anonymous viewers |
| ✅ Public GitHub repository | Public since 2026-12-20; opens without a GitHub account |
| ✅ Custom icon set, favicon, editorial landing, phone layout | Done |
| ✅ Demo video with a human speaker | Recorded in the Fireworks dashboard recorder and submitted 2026-12-20 |
| ✅ Hosted on Vercel with the Fireworks key | 7/7 live checks pass; real races won on the hosted URL on 2026-12-19 and 2026-12-20 |

## Traction and tester feedback

Tachyon is a solo Indie-track entry. It has no waitlist, no paying users and no revenue. Beyond the builder and the automated test runs above, **seven people outside the project** tested the app on 2026-12-19 and 2026-12-20 and agreed to be quoted. Their feedback was used directly: the issues they raised were fixed the same day.

| Tester | Browser / device | In their words |
|---|---|---|
| Dora Nzube | Chrome, laptop | "L1 Surgical won rate-limiter.ts in 1.22s (6/6 tests passing) and Review & apply showed the diff cleanly, though the center code pane felt cramped with both sidebars open, the 'first green patch' timer started counting up while L1 still showed as testing, and long lines in the diff modal wrapped mid-word." |
| Emeka | Chrome, desktop | "The race worked surprisingly fast and all six tests passed. The interface is slightly overwhelming at first, but the winning patch was easy to review." |
| Thomas | Safari, MacBook | "The concept is really cool, although a short explanation of what each lane does would help first-time users." |
| Emmanuel | Firefox, Windows | "I'd love a more prominent summary showing exactly what the winning patch fixed." |
| Esther | Edge, Windows | "The idea of competing AI-generated fixes is impressive, especially when actual tests determine the winner." |
| Adetunji | Safari, iPhone | "I'd prefer a simplified layout on mobile, particularly when reviewing code changes." |
| Vincent | Chrome, Android | "A step-by-step guide for first-time users would make the experience more approachable." |

**What changed because of this feedback:**

- **First-time users (Emeka, Thomas, Vincent):** a short guide now opens automatically on a browser's first visit, and from the **Guide** button in the title bar at any time. It shows the four steps and what each lane is for, with its strategy and model.
- **Prominent winning summary (Emmanuel):** the focused winning patch now leads with a **Winning patch · L1 Surgical · 6/6 tests passed in the sandbox** line and the hypothesis in bold, instead of a small "Hypothesis" label.
- **Simpler mobile diff (Adetunji):** on phones the diff dialog opens unified only, with a single line-number column and horizontal scrolling instead of wrapped lines.
- **Earlier round (Dora Nzube):** the bug sidebar now starts collapsed on laptop-width screens (under 1360 px, unless a preference is saved) and both side panels are narrower; the "first green patch" slot shows "—" until a real patch has passed instead of a ticking clock; diff lines no longer wrap mid-word.

## The problem

A failing test tells you something is wrong, not how to fix it. Asking one model for a fix gives you one guess, and you only learn whether it works by running the tests yourself. The four shipped bugs are real examples of the kind of failure that wastes an afternoon: a TOCTOU race under `Promise.all` bursts, IEEE-754 penny loss in a multi-currency ledger, a cache stampede with poisoned failures, and a DAG scheduler that loses priority order and misses cycles. Each one ships with a test suite that fails on the shipped code.

## What it does

| You do | Tachyon does |
|---|---|
| Pick a bug or paste your own module and `node:test` suite | Runs the suite once for real to capture the baseline failure |
| Press **Run race** (⌘↵) | Launches five lanes on four models; each streams a complete fixed file with a `// HYPOTHESIS:` line |
| Watch | Every finished patch goes to its own temp directory and runs the real tests; the first pass is flagged winner |
| Press **Review & apply** | Shows a unified or side-by-side diff; **Apply & Re-verify ×3** writes the patch and runs three fresh sandboxes |
| Do nothing more | A Markdown report, a shareable replay link, a cost estimate, a duel of any two patches and a browser history are one click away |

![Tachyon workspace](docs/images/app-workspace.png)

*The workspace at `/app`: bug sidebar, source and test tabs, live sandbox output, and the race panel with each lane's model and strategy.*

![Tachyon on a phone](docs/images/app-mobile-race.png)

*The same workspace on a phone: bottom tabs (Bugs, Code, Race, Output), with the race options moved into the Race tab.*

![Live race winner with stop on first green](docs/images/app-winner.png)

*A real race on 2026-12-19 with Stop on first green: L1 Surgical wins in 1.34 s, three lanes are stopped, the cost strip and history update.*

![Flake check 3/3](docs/images/app-flake-check.png)

*Apply & Re-verify ×3 on the winning patch: 3/3 fresh sandbox runs green (0.17 s · 0.15 s · 0.15 s).*

![Patch duel](docs/images/app-duel.png)

*Patch duel: any two lanes' patches run side by side against the same tests in fresh sandboxes.*

![Recorded race replay](docs/images/app-replay.png)

*The replay link from that race, opened in `/replay`: the real event stream replays and the winner's diff is shown.*

## What runs live

- **Local:** `npm run dev` → Next.js 15.5.31 on Node 26.5 (CI uses Node 24). Four bugs, five lanes, sandbox, escalation, all features.
- **Hosted:** https://ontachyon.vercel.app — the same app on Vercel's Node runtime. Checked on 2026-12-19: **7/7 live HTTP checks pass** (pages 200, 4 bugs, Fireworks key present, sandbox PASS 1/1 in 397 ms, FAIL 0/1 in 263 ms), and a real race on the hosted URL produced a winner (L5 Contrarian, 6/6 tests, 1.63 s, 2 lanes stopped) — see [`docs/evidence/race-live-2026-12-19-vercel.txt`](docs/evidence/race-live-2026-12-19-vercel.txt). Re-checked on **2026-12-20**: 7/7 live checks still pass, and two more real races ran on the hosted URL — ledger (`ledger.ts`: L1 Surgical 5/5 in 2.17 s, 4 lanes stopped) and LRU cache (`ttl-lru-cache.ts`: L1 Surgical 5/5 in 1.72 s, 3 lanes stopped) — see [`docs/evidence/race-live-2026-12-20-vercel.txt`](docs/evidence/race-live-2026-12-20-vercel.txt).
- **Models:** `accounts/fireworks/routers/deepseek-v4p1-flash-1214-ultrafast`, `…-1017-ultrafast`, `kimi-k3p1-pro-ultrafast`, `glm-5p3-fast`; escalation fallback `kimi-k3p1-pro-ultrafast`; optional Claude via `ANTHROPIC_API_KEY`.
- **No database, no accounts.** Race history lives in the browser; replay links carry the race in the URL fragment.

## What is real and what is not

| Part | Real or not |
|---|---|
| Lane generation | **Real** Fireworks streaming calls |
| PASS / FAIL verdicts | **Real** `node:test` runs in fresh temp directories |
| Tokens, tok/s, TTGP | **Real**; token counts are the provider's `usage` once each stream ends (live tok/s counts chunks until then) |
| Stop on first green | **Real** abort of streaming lanes; "tokens saved" is an **estimate** |
| Cost, frontier comparison, speedup, sequential time | **Estimates** computed from real token counts and measured durations; labelled "(est.)" |
| Tier 2 with no closed key | **Real** call, to a Fireworks open-weight fallback (Kimi K3.1 Pro), clearly labelled as a fallback |
| Landing race log | **Illustrative** looping animation of a sample race; the measured strip beside it is real, dated data |
| `race:smoke` | Uses **scripted** model output on purpose (it is a test); never used by the app |
| Measured numbers on the landing page | Real results from the 2026-12-18 run, not live counters |

## Where trust sits

- The Fireworks key stays on the server. The sandbox process gets a minimal environment (`PATH`, `HOME`, `TMPDIR`, `NODE_ENV`) and never sees API keys ([`sandboxEnv`](src/lib/sandbox.ts)).
- Candidate code runs with `shell: false`, in its own process group, killed after 8 seconds; only `solution.ts` and `solution.test.ts` are ever written.
- The browser never talks to Fireworks directly; it talks to `/api/race` and `/api/verify`, which are rate-limited per IP (best effort, in memory).
- Nothing is uploaded: replay links are compressed into the URL fragment, history stays in `localStorage`.

## How it works

```text
 Browser (workspace at /app)                     Next.js server (Node runtime)
 ───────────────────────────                     ─────────────────────────────────────────────
 Run race ──POST /api/race──────────────────────▶  runRace()
                                                    ├─ sandbox: run ORIGINAL code → real baseline failure
   ◀── SSE: race:start (baseline + 5 lanes) ───────┤
                                                    ├─ 5 lanes in parallel on Fireworks (OpenAI-compatible stream)
   ◀── SSE: lane:token  (live tokens, tok/s) ──────┤    Surgical · Structural · Defensive · Rewrite · Contrarian
                                                    │    each returns the FULL fixed file + "// HYPOTHESIS:"
   ◀── SSE: lane:testing (code + diff) ────────────┤
                                                    ├─ sandbox per lane: /tmp/tachyon-sandbox-*/solution{,.test}.ts
   ◀── SSE: lane:result (PASS/FAIL, isWinner) ─────┤    tsx --test · shell:false · 8s SIGKILL · rm -rf in finally
                                                    │
                                                    ├─ no lane passed? → Tier 2 escalation
   ◀── SSE: escalation:start/token/result ─────────┤    Claude (Anthropic SDK) → OpenAI → Fireworks fallback
                                                    │    gets all 5 failed diffs + real traces; patch re-verified in sandbox
   ◀── SSE: race:complete (TTGP, speedup, cost) ───┘
 Review & apply ──POST /api/verify {runs: 3}────────▶ three fresh sandbox runs of the patched file
```

## The five lanes

| Lane | Strategy | Model (default) | Temp |
|---|---|---|---|
| Surgical | Minimal 1–5 line fix aimed at the exact failing assertion | DeepSeek V4.1 Flash 1214 (ultra-fast) | 0.2 |
| Structural | Repairs the underlying state / invariant flaw | Kimi K3.1 Pro (ultra-fast) | 0.4 |
| Defensive | Boundaries, async races, precision, guards | DeepSeek V4.1 Flash 1017 (ultra-fast) | 0.4 |
| Rewrite | Reimplements the logic from first principles | GLM 5.3 Flash (fast) | 0.6 |
| Contrarian | Distrusts the obvious trace; side effects, off-by-ones | DeepSeek V4.1 Flash 1214 (ultra-fast) | 0.7 |

Override any lane with `FIREWORKS_LANE_MODELS="surgical=<model id>,rewrite=<model id>"`. The 2026-12-18 measured table was recorded before per-lane models existed (all lanes on DeepSeek V4.1 Flash 1214 ultrafast); the 2026-12-19 run is the heterogeneous one.

## Features

- **5 strategies × 4 models.** Each lane pairs a debugging strategy with a different Fireworks open-weight model; the race panel shows the model on every lane.
- **Stop on first green.** Optional: the moment one patch passes, lanes still writing are cancelled; the panel shows lanes stopped and estimated tokens saved.
- **Flake check.** *Apply & Re-verify ×3* runs the patched file in three fresh sandboxes and reports 3/3, or which run failed.
- **Cost meter (estimate).** Provider prompt and completion tokens priced at Fireworks list prices, next to the same tokens on one frontier run.
- **Race report.** One click downloads a Markdown report: baseline output, every lane's model, hypothesis, timings, test result, diff, measured vs estimated.
- **Shareable replay.** Copies a `/replay#r=…` link with the whole race compressed into the link; nothing is uploaded.
- **Patch duel.** Pick any two patches and run both against the same tests in fresh sandboxes, side by side.
- **Race history.** Finished races stay in the browser with a TTGP trend line.
- **Rate limits.** Per-IP limits on `/api/race` (10 races / 10 min) and `/api/verify` (240 runs / min). `RATE_LIMIT_DISABLED=1` turns them off locally.

## Preloaded scenarios

Each scenario is a realistic module of about 60–90 lines with 5–6 tests, and each fails out of the box.

| Scenario | What breaks |
|---|---|
| Async token-bucket rate limiter | TOCTOU race under `Promise.all` bursts, stale refill timestamp, no capacity cap, impossible requests silently denied |
| Multi-currency ledger | IEEE-754 penny loss on splits, remainders dumped on the last party, FX conversion mutates input, float drift in balances |
| TTL + LRU cache | Cache stampede, failures cached forever, live entries evicted before expired ones, `get()` doesn't refresh recency |
| DAG task scheduler | Priority order lost for newly-ready tasks, cycles in disconnected components missed, failures don't cancel downstream tasks |

## Run it yourself

Requires Node 22+ (developed on Node 26).

```bash
npm install
cp .env.example .env.local     # then edit .env.local:
#   FIREWORKS_API_KEY=...        required: the 5 fast lanes (starts with fw_)
#   FIREWORKS_FAST_MODEL=...     optional: fallback for any lane without its own model
#   ANTHROPIC_API_KEY=...        optional: Tier 2 via Claude
npm run dev                     # http://localhost:3000  (landing) → Launch App → /app
# port busy?  npm run dev -- -p 3001
```

Defaults when the optional variables are unset:

| Variable | Default |
|---|---|
| `FIREWORKS_FAST_MODEL` | `accounts/fireworks/routers/deepseek-v4p1-flash-1214-ultrafast` |
| `FIREWORKS_LANE_MODELS` | per-lane defaults in [The five lanes](#the-five-lanes) |
| `FIREWORKS_ESCALATION_MODEL` | `accounts/fireworks/routers/kimi-k3p1-pro-ultrafast` |
| `CLOSED_ESCALATION_MODEL` (with `ANTHROPIC_API_KEY`) | `claude-opus-5-5` |
| `LANE_REASONING_EFFORT` | `low` (also `none`, `medium`, `high`; any other value omits the parameter) |

Without `FIREWORKS_API_KEY` the app still loads, shows a setup notice, and baseline test runs still work. Model `auto` (Nexus Auto) needs a Nexus sign-in and returns 403 with a plain Fireworks platform key, so the defaults use the ultra-fast router models.

### Using it

`/` is the landing page; **Launch App** opens the workspace at `/app`.

- **Sidebar (Bugs / Your code):** the four bugs with how many tests pass, plus `custom.ts` to paste your own module and `node:test` suite. Collapse with the toolbar button or `⌘B`.
- **Editor:** tabs for source, tests and the live candidate patch; the sandbox output panel below shows the real run.
- **Race panel:** first green patch, aggregate tok/s, speedup (est.), estimated cost, the five lanes on one time scale, and past races. **Also run Tier 2** runs escalation even when a lane wins; lane results are never altered.
- **Review & apply:** unified or side-by-side diff, **Apply & Re-verify ×3**, **Download .patch**.
- **On phones** (under 768px) a bottom tab bar (Bugs, Code, Race, Output) replaces the three columns; the race options move into the Race tab.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js (`dev -- -p 3001` to change the port) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run verify:scenarios` | Proves every scenario fails in the real sandbox, every reference fix passes, and the sandbox safety guarantees hold |
| `npm run race:smoke` | Race orchestration with scripted model output and the real sandbox: winner detection, malformed output, API errors, escalation, forced escalation, stop-on-first-green |
| `npm run race:live -- [scenarioId] [--force-escalation] [--stop-on-green]` | A real race in the terminal using `.env.local` |
| `node scripts/evidence/verify.mjs` | Keyless: runs both proof scripts and prints the check counts |
| `node scripts/evidence/check-live.mjs [url]` | Keyless: live HTTP and sandbox checks against a running instance |

Reference fixes in `scripts/reference/` exist only so `verify:scenarios` can prove each suite is satisfiable. The app and the lanes never see them.

## Sandbox safety

- Each run gets a unique temp directory; only `solution.ts` and `solution.test.ts` are ever written.
- Tests run with `spawn(process.execPath, [tsx, "--test", …], { shell: false })` in a minimal environment; API keys never reach candidate code.
- The process runs in its own process group; the whole group is SIGKILLed after 8 seconds (`SANDBOX_TIMEOUT_MS`).
- The temp directory is removed in `finally`. Inputs are capped at 100k characters.
- Process isolation, not a VM. Run Tachyon locally or on a host you trust with LLM-generated code.

## Limits a judge should know

- **Real execution, not a sandbox VM.** Process isolation on the host, not a container.
- **TypeScript and `node:test` only.** Suites run through tsx; other languages and frameworks are not supported.
- **Model output varies.** A lane can fail by producing no code block, timing out, or a provider error (for example HTTP 402 when the account balance is low). Those are reported as that lane's real result, never hidden — see the 2026-12-19 evidence file.
- **Estimates are estimates.** Speedup, USD cost, the frontier comparison and tokens saved are computed estimates, labelled "(est.)", not invoices.
- **Tier 2 without a closed key** is Kimi K3.1 Pro, a Fireworks open-weight fallback, labelled as such.
- **Live tok/s during a stream** counts streamed chunks until the provider's exact usage arrives at the end; final totals are the provider's numbers.
- **Rate limits are best-effort.** Counters live in memory per server instance; on serverless each warm instance has its own.
- **Race history** lives in browser `localStorage`; nothing is synced or stored on a server.
- **Replay links** carry the race inside the URL fragment; very long races make long links and need a browser with `CompressionStream`.
- **The landing race log** is illustrative; the measured figures beside it are real, dated results.
- **Deployment** needs a Node runtime that can spawn child processes (VPS, Docker, or Vercel Node functions with the included file tracing). It is not a static export.

## Third-party work and credits

Everything in `src/` and `scripts/` was written during the build period (first commit 2026-12-18). Third-party building blocks:

- **Next.js 15**, **React 19**, **Tailwind CSS v4** — framework and styling.
- **Fireworks AI inference API** — all lane and fallback-escalation calls, through the `openai` SDK pointed at the Fireworks endpoint.
- **Anthropic SDK** — optional Tier 2 Claude escalation when `ANTHROPIC_API_KEY` is set.
- **`diff`** — unified and side-by-side patch rendering.
- **Geist, JetBrains Mono and Instrument Serif** — fonts via `next/font`.
- **Node.js `node:test` and `tsx`** — the real test runner inside the sandbox.
- The icon set (`src/components/icons.tsx`), the Tachyon mark, the scenarios and the reference fixes are original to this project. `lucide-react` was used early on and removed.

## AI assistance disclosure

Tachyon was built for the Fireworks Ultra-fast Buildathon. In line with the submission rules:

- **Code and design:** written with an AI coding agent, Claude Code (Anthropic), with the human builder directing the product decisions, testing the app in the browser, and approving each change. Part of the build was done with Claude Code routed through **Fireworks Nexus** (`nexus claude on`, model `auto`), which routes the coding agent to Fireworks models; those sessions are what the Nexus Analytics → Usage and Savings screenshots cover. The Nexus Usage chart for the last 7 days (captured 2026-12-20) shows 679.50M tokens, overwhelmingly on `deepseek-v4p1-flash-1214`, with smaller series on other open-weight models and on closed models listed in the chart legend; the Savings view shows $268 saved against an estimated $277 Claude Opus 5.5 baseline at a 93% cache hit rate. The Nexus-routed work included the README and disclosure, the live race runs on all four scenarios, the per-lane model configuration, the cost/report/replay/duel features, the landing and phone redesigns, the icon set, the CI workflow and the evidence scripts. Code written before Nexus was connected was produced by Claude Code without Nexus routing.
- **Runtime models:** the app calls Fireworks directly with a Fireworks API key. Fast lanes use the four router models above; the Tier 2 fallback is Kimi K3.1 Pro. Tier 2 can use Claude through `ANTHROPIC_API_KEY` if configured; the measured results were produced without a closed-model key.
- **Results:** the measured table comes from real runs against the real sandbox. Estimated figures are labelled as estimates wherever they appear.

## Repository layout

```text
src/app/page.tsx               landing page
src/app/app/page.tsx           loads scenarios + key status → <Workbench/>
src/app/replay/page.tsx        read-only replay of a race encoded in the URL hash
src/app/api/race/route.ts      POST → SSE race stream
src/app/api/scenarios/route.ts GET  → scenarios + config status
src/app/api/verify/route.ts    POST → sandbox run(s): preview, flake check (runs: 3), duels
src/lib/sandbox.ts             isolated temp-dir test runner
src/lib/racer.ts               5-lane orchestrator, prompts, patch extraction, escalation, stop-on-first-green
src/lib/lanes.ts               lane strategies + per-lane model defaults
src/lib/fireworks.ts           Fireworks streaming + TokenMeter telemetry
src/lib/escalation.ts          Tier 2: Anthropic → OpenAI → Fireworks fallback
src/lib/pricing.ts             Fireworks list prices → cost estimates
src/lib/report.ts              Markdown race report
src/lib/replay.ts              compress / decompress a race into a link
src/lib/history.ts             browser race history
src/lib/rateLimit.ts           per-IP rate limits
src/lib/raceState.ts           pure reducer: SSE events → UI state
src/lib/scenarios.ts           4 preloaded buggy modules + real failing tests
src/components/Workbench.tsx   editor workspace: sidebar, tabs, output, race panel, phone tabs
src/components/icons.tsx       custom icon set
src/components/ide/*           Explorer, CodeView/CodeEditor, DiffView, RacePanel, HistoryPanel
src/components/DiffModal.tsx   unified / side-by-side diff, Apply & Re-verify ×3, .patch export
src/components/DuelModal.tsx   two patches, same tests, side by side
scripts/verify-scenarios.ts    keyless sandbox proof
scripts/race-smoke.ts          scripted orchestration test; --live runs real races
scripts/evidence/*             keyless evidence scripts (verify, check-live)
scripts/reference/*            reference fixes used only by verify:scenarios
docs/evidence/*                raw recorded outputs and race evidence JSON
docs/images/*                  screenshots
.github/workflows/ci.yml       CI: typecheck, lint, build, keyless checks
```

## Docs

- [Limits a judge should know](#limits-a-judge-should-know)
- [What is real and what is not](#what-is-real-and-what-is-not)
- [AI assistance disclosure](#ai-assistance-disclosure)
- [`docs/evidence/`](docs/evidence/) — raw outputs and race evidence
- [`SPEC.md`](SPEC.md) — the original product and technical specification
