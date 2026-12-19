// 5-lane speculative patch racer.
//
// 1. Runs the original code in the sandbox to capture the real baseline failure.
// 2. Launches 5 lanes in parallel, each with a distinct debugging strategy, streaming tokens.
// 3. Each lane's full-file patch is run against the real test suite; the first green patch wins.
// 4. If no lane passes (or escalation is forced for a demo), every failed attempt + its sandbox
//    trace is escalated to Tier 2, whose patch is also verified in the sandbox.

import { createTwoFilesPatch } from "diff";
import { runSandbox } from "./sandbox";
import type { StreamProgress, StreamRequest, TextStreamer } from "./fireworks";
import { LANE_SPECS, laneMetas, type LaneSpec } from "./lanes";
import { frontierCostUsd, modelCostUsd } from "./pricing";
import type {
  EscalationModelInfo,
  LaneId,
  RaceEvent,
  RaceRequest,
  SandboxResult,
} from "./types";

// ─── Prompts ────────────────────────────────────────────────────────────────

const OUTPUT_CONTRACT = `Output contract (strict):
- Respond with ONLY one fenced code block: \`\`\`ts ... \`\`\` containing the COMPLETE fixed contents of solution.ts.
- The first line inside the block must be: // HYPOTHESIS: <one sentence naming the root cause you fixed>
- Keep every export (names, signatures, types) compatible: the test file imports from "./solution".
- Never edit, weaken, or special-case the tests. Use only Node built-ins; no external packages.
- No prose before or after the code block.`;

const MAX_TRACE_CHARS = 3_500;

function clip(text: string, max: number): string {
  return text.length > max ? text.slice(0, max) + "\n…[truncated]" : text;
}

function lanePrompt(spec: LaneSpec, req: RaceRequest, baseline: SandboxResult) {
  const system = `You are the "${spec.name}" lane in a parallel speculative patch race: 5 lanes with different debugging strategies race to produce a patch that makes a real test suite pass. Your patch is judged ONLY by actually running the tests.

Your strategy: ${spec.directive}

${OUTPUT_CONTRACT}`;
  const user = `File under test: ${req.filename ?? "solution.ts"} (written to solution.ts in the sandbox)

=== solution.ts (buggy) ===
\`\`\`ts
${req.code}
\`\`\`

=== solution.test.ts (must pass, do not modify) ===
\`\`\`ts
${req.testCode}
\`\`\`

=== Real failing test output (${baseline.testsPassed}/${baseline.testsTotal} passing) ===
${clip(baseline.failureSummary, MAX_TRACE_CHARS)}

Return the complete fixed solution.ts now.`;
  return { system, user };
}

interface FailedAttempt {
  name: string;
  hypothesis: string | null;
  diff: string | null;
  failure: string;
}

function escalationPrompt(req: RaceRequest, baseline: SandboxResult, attempts: FailedAttempt[]) {
  const system = `You are the Tier 2 escalation engineer in a speculative patch racer. Five fast models each tried a different strategy to fix a bug and ALL of their patches failed a real test suite. You receive every failed attempt with its real sandbox output. Find the deeper root cause(s) they missed — often several interacting bugs — and produce a patch that passes every test.

${OUTPUT_CONTRACT}`;
  const attemptText = attempts
    .map(
      (a, i) => `--- Failed attempt ${i + 1}: ${a.name} lane ---
Hypothesis: ${a.hypothesis ?? "(none given)"}
Diff:
${a.diff ? clip(a.diff, 2_500) : "(no usable code produced)"}
Sandbox result:
${clip(a.failure, 1_800)}`,
    )
    .join("\n\n");
  const user = `=== solution.ts (original, buggy) ===
\`\`\`ts
${req.code}
\`\`\`

=== solution.test.ts (must pass, do not modify) ===
\`\`\`ts
${req.testCode}
\`\`\`

=== Original failing output (${baseline.testsPassed}/${baseline.testsTotal} passing) ===
${clip(baseline.failureSummary, MAX_TRACE_CHARS)}

=== All fast-lane attempts (every one FAILED) ===
${attemptText}

Return the complete fixed solution.ts now.`;
  return { system, user };
}

// ─── Parsing & diffs ────────────────────────────────────────────────────────

export interface ExtractedPatch {
  code: string;
  hypothesis: string | null;
}

/** Pull the patched file out of a model response: the longest complete fenced code block. */
export function extractPatch(text: string): ExtractedPatch | null {
  const cleaned = text.replace(/<think>[\s\S]*?<\/think>/g, "");
  const blocks: string[] = [];
  const re = /```[a-zA-Z]*[^\n]*\n([\s\S]*?)```/g;
  for (let m = re.exec(cleaned); m; m = re.exec(cleaned)) blocks.push(m[1]);
  const code = blocks.sort((a, b) => b.length - a.length)[0]?.trimEnd();
  if (!code || code.trim().length === 0) return null;
  const hyp = code.match(/^\s*\/\/\s*HYPOTHESIS:\s*(.+)$/m);
  return { code: code + "\n", hypothesis: hyp ? hyp[1].trim() : null };
}

export function makeDiff(filename: string, original: string, patched: string): string {
  return createTwoFilesPatch(`a/${filename}`, `b/${filename}`, original, patched, "", "", { context: 3 });
}

// ─── Race orchestration ─────────────────────────────────────────────────────

export interface RaceDeps {
  fastStreamer: TextStreamer;
  fastModel: string;
  /** Optional model per lane (heterogeneous lanes). Lanes without an entry use fastModel. */
  laneModels?: Partial<Record<LaneId, string>>;
  escalation: { info: EscalationModelInfo; streamer: TextStreamer } | null;
  /** Override generation limits (used by tests). */
  laneTimeoutMs?: number;
  escalationTimeoutMs?: number;
}

const LANE_MAX_TOKENS = 8_192;
/**
 * Fast lanes keep thinking short: at the default effort, thinking models can spend the whole
 * token budget reasoning and never emit the patch. Set LANE_REASONING_EFFORT=default to omit it.
 */
function laneReasoningEffort(): StreamRequest["reasoningEffort"] {
  const v = (process.env.LANE_REASONING_EFFORT ?? "low").trim().toLowerCase();
  return v === "none" || v === "low" || v === "medium" || v === "high" ? v : undefined;
}
const ESCALATION_MAX_TOKENS = 32_000;
const DEFAULT_LANE_TIMEOUT_MS = 60_000;
const DEFAULT_ESCALATION_TIMEOUT_MS = 240_000;
const TOKEN_FLUSH_MS = 40;

interface LaneOutcome {
  spec: LaneSpec;
  model: string;
  passed: boolean;
  tokens: number;
  promptTokens: number;
  cachedTokens: number;
  generationMs: number;
  totalMs: number;
  hypothesis: string | null;
  diff: string | null;
  failure: string;
  /** Aborted early because another lane went green first. */
  cancelled?: boolean;
}

/** Coalesces high-frequency token chunks into ~25 events/sec per stream. */
function tokenBatcher(flush: (chunk: string, reasoning: boolean, last: StreamProgress) => void) {
  let buffer = "";
  let bufferReasoning = false;
  let last: StreamProgress | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const drain = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (buffer && last) flush(buffer, bufferReasoning, last);
    buffer = "";
  };
  return {
    push(p: StreamProgress) {
      if (buffer && p.reasoning !== bufferReasoning) drain(); // never mix reasoning and answer text
      bufferReasoning = p.reasoning;
      buffer += p.chunk;
      last = p;
      if (!timer) timer = setTimeout(drain, TOKEN_FLUSH_MS);
    },
    drain,
  };
}

function laneFailureReason(outcomes: LaneOutcome[]): string {
  const testFailures = outcomes.filter((o) => !o.passed && o.diff !== null).length;
  const errored = outcomes.length - testFailures - outcomes.filter((o) => o.passed).length;
  if (errored === 0) return `All ${testFailures} fast-lane patches failed the real test suite.`;
  if (testFailures === 0) return `All ${errored} fast lanes errored before producing a testable patch.`;
  return `No fast lane passed: ${testFailures} patches failed the real test suite, ${errored} lanes errored.`;
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.name === "AbortError" ? "aborted" : err.message;
  return String(err);
}

export async function runRace(
  req: RaceRequest,
  emit: (event: RaceEvent) => void,
  deps: RaceDeps,
  signal?: AbortSignal,
): Promise<void> {
  const filename = req.filename?.trim() || "solution.ts";
  const raceId = crypto.randomUUID();
  const stopOnFirstGreen = Boolean(req.stopOnFirstGreen);
  const laneModels: Record<LaneId, string> = {
    surgical: deps.laneModels?.surgical ?? deps.fastModel,
    structural: deps.laneModels?.structural ?? deps.fastModel,
    defensive: deps.laneModels?.defensive ?? deps.fastModel,
    rewrite: deps.laneModels?.rewrite ?? deps.fastModel,
    contrarian: deps.laneModels?.contrarian ?? deps.fastModel,
  };

  const baseline = await runSandbox({ code: req.code, testCode: req.testCode });
  if (baseline.passed) {
    emit({
      type: "race:error",
      kind: "input",
      message: `Baseline already passes (${baseline.testsPassed}/${baseline.testsTotal}) — there is no failing test to fix.`,
    });
    return;
  }

  emit({
    type: "race:start",
    raceId,
    baselineFailure: {
      stdout: baseline.stdout,
      stderr: baseline.stderr,
      durationMs: baseline.durationMs,
      testsPassed: baseline.testsPassed,
      testsTotal: baseline.testsTotal,
      failureSummary: baseline.failureSummary,
    },
    lanes: laneMetas(laneModels),
  });

  const t0 = performance.now();
  let winner: LaneId | "escalation" | null = null;
  let ttgpMs: number | null = null;
  // Aborted when stop-on-first-green fires, so lanes still streaming stop generating tokens.
  const stopCtrl = new AbortController();
  const stoppedLanes: LaneId[] = [];

  const runLane = async (spec: LaneSpec): Promise<LaneOutcome> => {
    const model = laneModels[spec.id];
    const { system, user } = lanePrompt(spec, req, baseline);
    const batch = tokenBatcher((chunk, reasoning, p) =>
      emit({
        type: "lane:token",
        laneId: spec.id,
        chunk,
        reasoning,
        totalTokens: p.totalTokens,
        tokPerSec: p.tokPerSec,
        elapsedMs: p.elapsedMs,
      }),
    );
    const laneSignal = AbortSignal.any([
      ...(signal ? [signal] : []),
      stopCtrl.signal,
      AbortSignal.timeout(deps.laneTimeoutMs ?? DEFAULT_LANE_TIMEOUT_MS),
    ]);

    let tokens = 0;
    let liveTokens = 0;
    let promptTokens = 0;
    let cachedTokens = 0;
    let generationMs = 0;
    let tokPerSec = 0;
    const fail = (error: string, extra: Partial<LaneOutcome> = {}): LaneOutcome => {
      const totalMs = Math.round(performance.now() - t0);
      emit({
        type: "lane:result",
        laneId: spec.id,
        passed: false,
        testDurationMs: 0,
        totalMs,
        testsPassed: 0,
        testsTotal: 0,
        stdout: "",
        stderr: error,
        isWinner: false,
        error,
        promptTokens,
        cachedTokens,
        completionTokens: tokens,
      });
      return {
        spec,
        model,
        passed: false,
        tokens,
        promptTokens,
        cachedTokens,
        generationMs,
        totalMs,
        hypothesis: null,
        diff: null,
        failure: error,
        ...extra,
      };
    };

    const stopEarly = (partialTokens: number): LaneOutcome => {
      stoppedLanes.push(spec.id);
      const totalMs = Math.round(performance.now() - t0);
      emit({
        type: "lane:result",
        laneId: spec.id,
        passed: false,
        testDurationMs: 0,
        totalMs,
        testsPassed: 0,
        testsTotal: 0,
        stdout: "",
        stderr: "",
        isWinner: false,
        cancelled: true,
        completionTokens: partialTokens,
      });
      return {
        spec,
        model,
        passed: false,
        tokens: partialTokens,
        promptTokens: 0,
        cachedTokens: 0,
        generationMs: generationMs || totalMs,
        totalMs,
        hypothesis: null,
        diff: null,
        failure: "Stopped early: another lane produced a passing patch first.",
        cancelled: true,
      };
    };

    let text: string;
    try {
      const result = await deps.fastStreamer(
        {
          model,
          system,
          user,
          temperature: spec.temperature,
          maxTokens: LANE_MAX_TOKENS,
          reasoningEffort: laneReasoningEffort(),
          signal: laneSignal,
        },
        (p) => {
          liveTokens = p.totalTokens;
          batch.push(p);
        },
      );
      batch.drain();
      text = result.text;
      tokens = result.totalTokens;
      promptTokens = result.promptTokens ?? 0;
      cachedTokens = result.cachedTokens ?? 0;
      generationMs = result.elapsedMs;
      tokPerSec = result.tokPerSec;
    } catch (err) {
      batch.drain();
      // Stopped early because a sibling lane already went green: not a failure.
      if (stopCtrl.signal.aborted && !signal?.aborted) return stopEarly(liveTokens);
      generationMs = Math.round(performance.now() - t0);
      return fail(`Generation failed: ${errorMessage(err)}`);
    }

    // Some SDK streams end cleanly with partial text when aborted instead of throwing.
    // Either way, a lane stopped by stop-on-first-green is "stopped", never a failed patch.
    if (stopCtrl.signal.aborted && !signal?.aborted) {
      batch.drain();
      return stopEarly(tokens);
    }

    const patch = extractPatch(text);
    if (!patch) return fail("Model output contained no fenced code block with a patched file.");

    const diff = makeDiff(filename, req.code, patch.code);
    emit({
      type: "lane:testing",
      laneId: spec.id,
      hypothesis: patch.hypothesis,
      code: patch.code,
      diff,
      generationMs,
      tokPerSec,
    });

    let verdict: SandboxResult;
    try {
      verdict = await runSandbox({ code: patch.code, testCode: req.testCode });
    } catch (err) {
      return fail(`Sandbox error: ${errorMessage(err)}`, { hypothesis: patch.hypothesis, diff });
    }

    const totalMs = Math.round(performance.now() - t0);
    let isWinner = false;
    if (verdict.passed && winner === null) {
      winner = spec.id;
      ttgpMs = totalMs;
      isWinner = true;
      // Stop-on-first-green: abort the lanes that are still generating.
      if (stopOnFirstGreen) stopCtrl.abort();
    }
    emit({
      type: "lane:result",
      laneId: spec.id,
      passed: verdict.passed,
      testDurationMs: verdict.durationMs,
      totalMs,
      testsPassed: verdict.testsPassed,
      testsTotal: verdict.testsTotal,
      stdout: verdict.stdout,
      stderr: verdict.stderr,
      isWinner,
      promptTokens,
      cachedTokens,
      completionTokens: tokens,
    });
    return {
      spec,
      model,
      passed: verdict.passed,
      tokens,
      promptTokens,
      cachedTokens,
      generationMs,
      totalMs,
      hypothesis: patch.hypothesis,
      diff,
      failure: verdict.passed ? "" : verdict.failureSummary,
    };
  };

  const outcomes = await Promise.all(LANE_SPECS.map(runLane));
  const parallelWallMs = Math.max(...outcomes.map((o) => o.totalMs), 1);
  const sequentialEstimateMs = outcomes.reduce((sum, o) => sum + o.totalMs, 0);
  const laneTokens = outcomes.reduce((sum, o) => sum + o.tokens, 0);
  const lanePromptTokens = outcomes.reduce((sum, o) => sum + o.promptTokens, 0);
  const longestGenerationMs = Math.max(...outcomes.map((o) => o.generationMs), 1);
  let totalTokens = laneTokens;
  let totalPromptTokens = lanePromptTokens;
  let totalCachedTokens = outcomes.reduce((sum, o) => sum + o.cachedTokens, 0);

  // Estimate of tokens the stopped lanes would have generated: average of the lanes that finished.
  const finishedTokenCounts = outcomes.filter((o) => !o.cancelled && o.tokens > 0).map((o) => o.tokens);
  const estimatedTokensSaved =
    stoppedLanes.length > 0 && finishedTokenCounts.length > 0
      ? Math.round((finishedTokenCounts.reduce((a, b) => a + b, 0) / finishedTokenCounts.length) * stoppedLanes.length)
      : 0;

  // Estimated cost at Fireworks list prices (fast lanes). Escalation tokens are added below when priced.
  let estimatedCostUsd: number | null = null;
  {
    const costs = outcomes
      .filter((o) => !o.cancelled)
      .map((o) => modelCostUsd(o.model, { promptTokens: o.promptTokens, cachedTokens: o.cachedTokens, completionTokens: o.tokens }));
    const known = costs.filter((c): c is number => c !== null);
    if (known.length > 0) estimatedCostUsd = known.reduce((a, b) => a + b, 0);
  }

  // ── Tier 2 escalation ──
  const forced = Boolean(req.forceEscalationDemo);
  let escalationTokens = 0;
  let escalationPromptTokens = 0;
  let escalationCachedTokens = 0;
  if ((winner === null || forced) && !signal?.aborted) {
    if (!deps.escalation) {
      emit({ type: "race:error", kind: "setup", message: "All fast lanes failed and no escalation model is configured." });
    } else {
      const failedCount = outcomes.filter((o) => !o.passed).length;
      const escT0 = performance.now();
      emit({
        type: "escalation:start",
        reason: forced
          ? winner
            ? `Escalation demo forced — fast lane "${winner}" already won; Tier 2 runs for comparison.`
            : "Escalation demo forced — and all 5 fast lanes failed."
          : laneFailureReason(outcomes),
        failedLanesCount: failedCount,
        model: deps.escalation.info,
        forced,
      });

      const attempts: FailedAttempt[] = outcomes.map((o) => ({
        name: o.spec.name,
        hypothesis: o.hypothesis,
        diff: o.diff,
        failure: o.passed ? "PASSED" : o.cancelled ? "Stopped early (another lane passed first)." : o.failure,
      }));
      const { system, user } = escalationPrompt(req, baseline, attempts);
      const batch = tokenBatcher((chunk, reasoning, p) =>
        emit({ type: "escalation:token", chunk, reasoning, totalTokens: p.totalTokens, tokPerSec: p.tokPerSec, elapsedMs: p.elapsedMs }),
      );
      const escSignal = AbortSignal.any([
        ...(signal ? [signal] : []),
        AbortSignal.timeout(deps.escalationTimeoutMs ?? DEFAULT_ESCALATION_TIMEOUT_MS),
      ]);

      const escFail = (error: string, extra: { hypothesis?: string | null; code?: string; diff?: string } = {}) =>
        emit({
          type: "escalation:result",
          passed: false,
          hypothesis: extra.hypothesis ?? null,
          code: extra.code ?? "",
          diff: extra.diff ?? "",
          testDurationMs: 0,
          totalMs: Math.round(performance.now() - escT0),
          testsPassed: 0,
          testsTotal: 0,
          stdout: "",
          stderr: error,
          error,
        });

      try {
        const result = await deps.escalation.streamer(
          {
            model: deps.escalation.info.model,
            system,
            user,
            temperature: 0.3,
            maxTokens: ESCALATION_MAX_TOKENS,
            signal: escSignal,
          },
          (p) => batch.push(p),
        );
        batch.drain();
        totalTokens += result.totalTokens;
        escalationTokens = result.totalTokens;
        escalationPromptTokens = result.promptTokens ?? 0;
        escalationCachedTokens = result.cachedTokens ?? 0;
        totalPromptTokens += escalationPromptTokens;
        totalCachedTokens += escalationCachedTokens;
        const escCost = modelCostUsd(deps.escalation.info.model, {
          promptTokens: escalationPromptTokens,
          cachedTokens: escalationCachedTokens,
          completionTokens: escalationTokens,
        });
        if (escCost !== null) estimatedCostUsd = (estimatedCostUsd ?? 0) + escCost;
        const patch = extractPatch(result.text);
        if (!patch) {
          escFail("Escalation output contained no fenced code block with a patched file.");
        } else {
          const diff = makeDiff(filename, req.code, patch.code);
          const verdict = await runSandbox({ code: patch.code, testCode: req.testCode });
          if (verdict.passed && winner === null) {
            winner = "escalation";
            ttgpMs = Math.round(performance.now() - t0);
          }
          emit({
            type: "escalation:result",
            passed: verdict.passed,
            hypothesis: patch.hypothesis,
            code: patch.code,
            diff,
            testDurationMs: verdict.durationMs,
            totalMs: Math.round(performance.now() - escT0),
            testsPassed: verdict.testsPassed,
            testsTotal: verdict.testsTotal,
            stdout: verdict.stdout,
            stderr: verdict.stderr,
          });
        }
      } catch (err) {
        batch.drain();
        escFail(`Escalation failed: ${errorMessage(err)}`);
      }
    }
  }

  const frontierEstimateUsd = frontierCostUsd({
    promptTokens: totalPromptTokens,
    cachedTokens: totalCachedTokens,
    completionTokens: totalTokens,
  });

  emit({
    type: "race:complete",
    winnerLaneId: winner,
    ttgpMs,
    aggregateTokPerSec: Math.round(laneTokens / (longestGenerationMs / 1000)),
    sequentialEstimateMs,
    parallelWallMs,
    // No generated tokens means nothing actually raced: report no speedup rather than a fake one.
    speedupFactor: laneTokens > 0 ? Math.round((sequentialEstimateMs / parallelWallMs) * 10) / 10 : 0,
    totalTokens,
    totalPromptTokens,
    stoppedLanes,
    estimatedTokensSaved,
    estimatedCostUsd,
    frontierEstimateUsd,
  });
}
