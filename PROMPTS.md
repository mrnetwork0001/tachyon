# Ready-to-Paste Prompts for `nexus claude`

Launch Claude Code through Fireworks Nexus inside `/Users/mrnetwork/Tachyon`:

```bash
cd /Users/mrnetwork/Tachyon
nexus claude
```

Make sure your model is set to **Nexus Auto**, then paste these prompts one phase at a time!

---

## Prompt 1 — Phase 1: Scaffold + Sandbox + 4 Real Failing Scenarios
```text
Read CLAUDE.md and SPEC.md completely.

Execute Phase 1:
1. Initialize a Next.js 15 (App Router, TypeScript, Tailwind CSS v4) project in this directory without overwriting CLAUDE.md, SPEC.md, PROMPTS.md, .env.example, or .gitignore.
2. Install required packages: openai, @anthropic-ai/sdk, lucide-react, diff, @types/diff, tsx.
3. Create src/lib/types.ts, src/lib/sandbox.ts, and src/lib/scenarios.ts with all 4 realistic buggy TypeScript scenarios and their unit tests (using node:test + node:assert/strict so `npx tsx --test` executes in <300ms).
4. Write a quick verification script and run it to prove all 4 preloaded scenarios genuinely FAIL in the sandbox and report real stderr + durationMs.
```

---

## Prompt 2 — Phase 2: 5-Lane Parallel Racer + Fireworks Streaming + Closed Escalation
```text
Execute Phase 2 from CLAUDE.md and SPEC.md:
1. Implement src/lib/fireworks.ts (OpenAI SDK streaming against FIREWORKS_BASE_URL with accurate real-time token counting and tok/s telemetry).
2. Implement src/lib/escalation.ts (Tier 2 closed-model escalation via Anthropic SDK, with OpenAI and Fireworks fallback if keys are absent).
3. Implement src/lib/racer.ts (5 parallel speculative lanes with the 5 distinct strategies from SPEC.md, real-time SSE emission, first-green-patch winner detection, and automatic Tier 2 escalation if all 5 fail).
4. Implement POST /api/race (SSE stream), GET /api/scenarios, and POST /api/verify.
5. Run `npx tsc --noEmit` and test `/api/scenarios` and `/api/race` end-to-end to verify clean compilation and streaming.
```

---

## Prompt 3 — Phase 3: Mission Control Race Track UI
```text
Execute Phase 3 from CLAUDE.md and SPEC.md:
Build the complete dark Mission Control UI in src/app/page.tsx and src/components/*:
- TelemetryBar.tsx (live aggregate tok/s, TTGP, Speedup vs Sequential, Open vs Closed tier badge)
- ScenarioPicker.tsx (4 preloaded bugs + "Custom Code" tab where judges can paste their own buggy TS code & test + optional "Test Escalation Mode" toggle)
- RaceTrack.tsx & LaneCard.tsx (5 parallel lanes streaming live tokens, per-lane tok/s meter, status transitions STREAMING -> TESTING -> WINNER/PASSED/FAILED, expandable test logs)
- EscalationBanner.tsx (dramatic amber panel when Tier 2 Closed Escalation triggers)
- DiffModal.tsx (winning patch unified/side-by-side diff, 1-click "Apply & Re-verify in Sandbox" button, and "Download .patch" button)

Follow the visual craft rules in CLAUDE.md strictly: crisp obsidian/slate dark theme, monospace telemetry, zero generic purple gradients, and the 5-lane race track immediately visible above the fold.
```

---

## Prompt 4 — Phase 4: Polish, End-to-End Verification & Demo Readiness
```text
Execute Phase 4:
1. Run `npm run build` and fix any TypeScript, ESLint, or Next.js build warnings/errors.
2. Start the dev server and verify all 4 scenarios + the Custom Code tab + "Apply & Re-verify" work end-to-end with zero console or server errors.
3. Add a crisp README.md explaining Tachyon, how it uses Fireworks Nexus Auto (Open + Closed weights), architecture diagram, and 2-minute setup instructions.
```
