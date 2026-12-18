// Shared types for Tachyon: scenarios, sandbox results, lanes, and the SSE race protocol.

// ─── Scenarios ──────────────────────────────────────────────────────────────

export type ScenarioDifficulty = "hard" | "gnarly" | "brutal";

export interface Scenario {
  id: string;
  title: string;
  /** Short one-liner shown in the scenario picker. */
  subtitle: string;
  /** Category tags, e.g. ["concurrency", "async"]. */
  tags: string[];
  difficulty: ScenarioDifficulty;
  /** Human description of the failure symptoms (no fix hints). */
  description: string;
  /** Display filename of the module under test. Sandbox always writes `solution.ts`. */
  filename: string;
  /** The buggy source module. */
  code: string;
  /** node:test + node:assert/strict suite; imports from "./solution". */
  testCode: string;
}

/** Scenario shape returned by GET /api/scenarios (identical today; kept separate for evolution). */
export type ScenarioSummary = Scenario;

// ─── Sandbox ────────────────────────────────────────────────────────────────

export type SandboxRunner = "tsx" | "node-strip-types";

export interface SandboxInput {
  code: string;
  testCode: string;
  /** Hard wall-clock limit. Defaults to 8000ms and can never exceed it. */
  timeoutMs?: number;
}

export interface SandboxResult {
  /** True only if the test process exited 0, ran ≥1 test, and reported 0 failures. */
  passed: boolean;
  /** Wall-clock time of the test process (spawn → exit). */
  durationMs: number;
  testsPassed: number;
  testsFailed: number;
  testsTotal: number;
  stdout: string;
  stderr: string;
  /** Condensed "✖ failing tests:" section (or stderr tail) for prompts and UI. */
  failureSummary: string;
  exitCode: number | null;
  timedOut: boolean;
  runner: SandboxRunner;
}

// ─── Lanes ──────────────────────────────────────────────────────────────────

export type LaneId = "surgical" | "structural" | "defensive" | "rewrite" | "contrarian";

export interface LaneMeta {
  id: LaneId;
  /** 1-based lane number shown in the UI. */
  index: number;
  name: string;
  /** One-line description of the debugging strategy. */
  strategy: string;
  temperature: number;
  model: string;
}

export type LaneStatus =
  | "idle"
  | "streaming"
  | "testing"
  | "winner"
  | "passed"
  | "failed"
  | "error";

export interface LaneState extends LaneMeta {
  status: LaneStatus;
  /** Raw streamed model output so far. */
  output: string;
  hypothesis: string | null;
  code: string | null;
  diff: string | null;
  totalTokens: number;
  tokPerSec: number;
  generationMs: number | null;
  testDurationMs: number | null;
  totalMs: number | null;
  testsPassed: number | null;
  testsTotal: number | null;
  stdout: string;
  stderr: string;
  error: string | null;
}

// ─── Escalation ─────────────────────────────────────────────────────────────

export type EscalationProvider = "anthropic" | "openai" | "fireworks-fallback";

export interface EscalationModelInfo {
  provider: EscalationProvider;
  model: string;
  /** UI badge label, e.g. "Claude · claude-sonnet-4-5" or "Fireworks fallback (no closed key)". */
  label: string;
}

// ─── Race request / SSE protocol ────────────────────────────────────────────

export interface RaceRequest {
  scenarioId?: string;
  code: string;
  testCode: string;
  filename?: string;
  /**
   * Always run Tier 2 escalation after the fast lanes, even if one passed, so it can be demoed
   * live. Lane results are never altered: every badge still reflects a real sandbox run.
   */
  forceEscalationDemo?: boolean;
}

export interface BaselineFailure {
  stdout: string;
  stderr: string;
  durationMs: number;
  testsPassed: number;
  testsTotal: number;
  failureSummary: string;
}

export interface RaceStartEvent {
  type: "race:start";
  raceId: string;
  baselineFailure: BaselineFailure;
  lanes: LaneMeta[];
}

export interface LaneTokenEvent {
  type: "lane:token";
  laneId: LaneId;
  chunk: string;
  /** True when the chunk is model reasoning rather than answer text. */
  reasoning?: boolean;
  totalTokens: number;
  tokPerSec: number;
  elapsedMs: number;
}

export interface LaneTestingEvent {
  type: "lane:testing";
  laneId: LaneId;
  hypothesis: string | null;
  code: string;
  diff: string;
  generationMs: number;
  tokPerSec: number;
}

export interface LaneResultEvent {
  type: "lane:result";
  laneId: LaneId;
  passed: boolean;
  testDurationMs: number;
  totalMs: number;
  testsPassed: number;
  testsTotal: number;
  stdout: string;
  stderr: string;
  isWinner: boolean;
  /** Set when the lane failed before reaching the sandbox (API error, no code block, ...). */
  error?: string;
}

export interface EscalationStartEvent {
  type: "escalation:start";
  reason: string;
  failedLanesCount: number;
  model: EscalationModelInfo;
  forced: boolean;
}

export interface EscalationTokenEvent {
  type: "escalation:token";
  chunk: string;
  reasoning?: boolean;
  totalTokens: number;
  tokPerSec: number;
  elapsedMs: number;
}

export interface EscalationResultEvent {
  type: "escalation:result";
  passed: boolean;
  hypothesis: string | null;
  code: string;
  diff: string;
  testDurationMs: number;
  totalMs: number;
  testsPassed: number;
  testsTotal: number;
  stdout: string;
  stderr: string;
  error?: string;
}

export interface RaceCompleteEvent {
  type: "race:complete";
  winnerLaneId: LaneId | "escalation" | null;
  ttgpMs: number | null;
  aggregateTokPerSec: number;
  sequentialEstimateMs: number;
  /** Wall-clock time of the parallel fast tier (slowest lane, generation + test). */
  parallelWallMs: number;
  speedupFactor: number;
  totalTokens: number;
}

export interface RaceErrorEvent {
  type: "race:error";
  message: string;
  /** "setup" = missing configuration the user must fix; "input" = bad request; "runtime" = anything else. */
  kind: "setup" | "input" | "runtime";
}

export type RaceEvent =
  | RaceStartEvent
  | LaneTokenEvent
  | LaneTestingEvent
  | LaneResultEvent
  | EscalationStartEvent
  | EscalationTokenEvent
  | EscalationResultEvent
  | RaceCompleteEvent
  | RaceErrorEvent;

export type RaceEventType = RaceEvent["type"];

// ─── Telemetry (client-side aggregate view) ─────────────────────────────────

export type RoutingTier = "open-fast" | "closed-escalation";

export interface Telemetry {
  aggregateTokPerSec: number;
  ttgpMs: number | null;
  sequentialEstimateMs: number | null;
  speedupFactor: number | null;
  tier: RoutingTier;
}

// ─── /api/scenarios (includes runtime config so the UI can show setup banners) ─

export interface AppConfigStatus {
  fireworksConfigured: boolean;
  fastModel: string;
  escalation: EscalationModelInfo | null;
}

export interface ScenariosResponse {
  scenarios: ScenarioSummary[];
  config: AppConfigStatus;
}

// ─── /api/verify ────────────────────────────────────────────────────────────

export interface VerifyRequest {
  code: string;
  testCode: string;
}

export type VerifyResponse = SandboxResult;
