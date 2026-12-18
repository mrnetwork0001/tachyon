# CLAUDE.md — Tachyon

You are building **Tachyon**, a **Live Speculative Patch Racer** for the **Fireworks Ultra-fast Buildathon (Indie Track · Open + Closed Weights)**.

## Mission
When a real codebase or test suite fails, Tachyon captures the failing code + test output, spawns **5 parallel speculative patch workers** on Fireworks ultra-fast open-weight models, compiles & runs each candidate patch inside an **isolated real test sandbox**, and hot-applies the first verified passing patch in seconds. If all 5 fast lanes fail, Tachyon automatically escalates their combined failure traces to a **closed frontier model** to synthesize a deep fix.

Read `SPEC.md` completely before implementing any phase.

## Tech Stack
- **Framework:** Next.js 15 (App Router, TypeScript, strict mode)
- **Styling:** Tailwind CSS v4 + Lucide icons (`lucide-react`)
- **Diff & Code UI:** `diff` (for unified/side-by-side diffs) + clean monospace code viewer
- **LLM Clients:**
  - Fireworks AI via OpenAI-compatible SDK (`openai` package pointed at `https://api.fireworks.ai/inference/v1`)
  - Closed-model escalation via Anthropic SDK (`@anthropic-ai/sdk`) or OpenAI SDK fallback
- **Sandbox Oracle:** Node.js `child_process` executing real `vitest run` (or `node --test`) inside isolated temp directories (`/tmp/tachyon-sandbox-<uuid>`) with strict 8s timeout and automatic cleanup
- **Streaming:** Server-Sent Events (`text/event-stream`) from `/api/race` so all 5 lanes stream tokens, live `tok/s`, and test results in real time

## Architecture & Directory Layout
```text
src/
  app/
    layout.tsx          # Dark mission-control shell, fonts (Geist / JetBrains Mono)
    page.tsx            # Main Tachyon Race Track workbench
    api/
      race/route.ts     # POST SSE endpoint: runs 5 parallel fast lanes + closed escalation
      scenarios/route.ts # GET preloaded showcase bug scenarios
      verify/route.ts   # POST standalone sandbox verification for applied/custom patches
  lib/
    fireworks.ts        # Fireworks streaming client + tok/s telemetry tracker
    escalation.ts       # Closed-model escalation client (Anthropic / OpenAI)
    racer.ts            # 5-lane speculative orchestrator, strategy prompts, SSE emitter
    sandbox.ts          # Isolated temp-dir sandbox runner (writes files, runs tests, parses results)
    scenarios.ts        # 4 preloaded real-world buggy TS modules + real failing tests
    types.ts            # Shared RaceEvent, LaneState, Scenario, Telemetry types
  components/
    TelemetryBar.tsx    # Aggregate tok/s, TTGP (Time-to-First-Green-Patch), Speedup vs Sequential
    ScenarioPicker.tsx  # 4 preloaded gnarly bugs + "Custom Bug" editor tab
    RaceTrack.tsx       # 5 parallel racing lanes with live streaming code, tok/s meter, status pills
    LaneCard.tsx        # Individual lane UI (strategy badge, live token stream, test log drawer)
    EscalationBanner.tsx # Visual closed-model escalation panel when all 5 fast lanes fail
    DiffModal.tsx       # Winning patch side-by-side diff, 1-click Apply & Re-verify, Export .patch
```

## Non-Negotiable Engineering Rules
1. **Real Execution Only:** Every `PASSED` / `FAILED` badge MUST come from actually executing the test suite in the sandbox against the candidate patched code. Never fake test results.
2. **Real Streaming & Telemetry:** Measure real `tokens / elapsedSeconds` per lane and aggregate across all 5 lanes. Show real TTGP (Time-to-First-Green-Patch) and estimated sequential time (`sum of all lane durations`).
3. **Graceful Key Handling:**
   - Primary fast tier uses `FIREWORKS_API_KEY`.
   - Closed escalation uses `ANTHROPIC_API_KEY` (or `OPENAI_API_KEY` if set; if neither is set, falls back to a stronger Fireworks reasoning model and labels the badge clearly).
   - Never crash on missing optional keys; surface a clear inline setup banner if `FIREWORKS_API_KEY` is missing.
4. **Sandbox Safety:**
   - Every sandbox run uses a unique temp dir, enforces a hard 8-second timeout, and always cleans up in `finally`.
   - Never allow arbitrary shell injection from custom inputs; write only fixed filenames (`solution.ts` and `solution.test.ts`) and run Vitest/Node directly with `shell: false`.
5. **Visual Craft:**
   - High-contrast obsidian/slate mission-control aesthetic (`#090B10` bg, `#111520` surfaces, crisp 1px `#1E2538` borders, cyan `#22D3EE` for fast lanes, emerald `#10B981` for verified pass, rose `#F43F5E` for fail, amber `#F59E0B` for closed escalation).
   - No generic purple gradients, no marketing fluff, no giant hero banners pushing the race track below the fold. The Race Track should be immediately visible and interactive on load.

## Build Order
Build and verify one phase at a time:
1. **Phase 1:** Scaffold Next.js 15 + Tailwind v4 + TypeScript + Vitest + `.env.local` support, types, and the 4 real failing scenarios in `src/lib/scenarios.ts`. Verify all 4 scenarios actually fail in the sandbox.
2. **Phase 2:** Build `sandbox.ts`, `fireworks.ts`, `escalation.ts`, and `racer.ts` + `/api/race` SSE endpoint. Verify a live 5-lane race end-to-end via curl/script.
3. **Phase 3:** Build the Mission Control UI (`TelemetryBar`, `ScenarioPicker`, `RaceTrack`, `LaneCard`, `EscalationBanner`, `DiffModal`) + Custom Bug tab.
4. **Phase 4:** Polish animations, add 1-click "Apply & Re-verify" + `.patch` export, test all 4 scenarios + custom input end-to-end, and ensure `npm run build` passes with zero TypeScript errors.
