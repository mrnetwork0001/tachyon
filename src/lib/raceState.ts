// Pure client-side race state: a reducer folding the SSE RaceEvent stream into UI state.
// Kept framework-free so it can be unit-tested in Node.

import type {
  BaselineFailure,
  EscalationModelInfo,
  LaneId,
  LaneMeta,
  LaneState,
  RaceCompleteEvent,
  RaceEvent,
  RoutingTier,
} from "./types";

const MAX_OUTPUT_CHARS = 16_000;
const MAX_REASONING_CHARS = 3_000;

export type RacePhase = "idle" | "racing" | "escalating" | "complete" | "error";

export interface UILaneState extends LaneState {
  reasoning: string;
  isWinner: boolean;
}

export type EscalationStatus = "streaming" | "passed" | "failed";

export interface EscalationUIState {
  model: EscalationModelInfo;
  reason: string;
  forced: boolean;
  failedLanesCount: number;
  status: EscalationStatus;
  output: string;
  reasoning: string;
  totalTokens: number;
  tokPerSec: number;
  elapsedMs: number;
  hypothesis: string | null;
  code: string | null;
  diff: string | null;
  testDurationMs: number | null;
  totalMs: number | null;
  testsPassed: number | null;
  testsTotal: number | null;
  stdout: string;
  stderr: string;
  error: string | null;
  isWinner: boolean;
}

export interface RaceUIState {
  phase: RacePhase;
  raceId: string | null;
  baseline: BaselineFailure | null;
  laneOrder: LaneId[];
  lanes: Partial<Record<LaneId, UILaneState>>;
  escalation: EscalationUIState | null;
  winner: LaneId | "escalation" | null;
  ttgpMs: number | null;
  complete: RaceCompleteEvent | null;
  error: { message: string; kind: "setup" | "input" | "runtime" } | null;
}

export const initialRaceState: RaceUIState = {
  phase: "idle",
  raceId: null,
  baseline: null,
  laneOrder: [],
  lanes: {},
  escalation: null,
  winner: null,
  ttgpMs: null,
  complete: null,
  error: null,
};

export type RaceAction =
  | { type: "reset" }
  | { type: "event"; event: RaceEvent }
  | { type: "client-error"; message: string };

function tail(text: string, max: number): string {
  return text.length > max ? text.slice(text.length - max) : text;
}

function freshLane(meta: LaneMeta): UILaneState {
  return {
    ...meta,
    status: "streaming",
    output: "",
    reasoning: "",
    hypothesis: null,
    code: null,
    diff: null,
    totalTokens: 0,
    tokPerSec: 0,
    generationMs: null,
    testDurationMs: null,
    totalMs: null,
    testsPassed: null,
    testsTotal: null,
    stdout: "",
    stderr: "",
    error: null,
    isWinner: false,
  };
}

function updateLane(state: RaceUIState, id: LaneId, patch: (lane: UILaneState) => Partial<UILaneState>): RaceUIState {
  const lane = state.lanes[id];
  if (!lane) return state;
  return { ...state, lanes: { ...state.lanes, [id]: { ...lane, ...patch(lane) } } };
}

function applyEvent(state: RaceUIState, event: RaceEvent): RaceUIState {
  switch (event.type) {
    case "race:start": {
      const lanes: Partial<Record<LaneId, UILaneState>> = {};
      for (const meta of event.lanes) lanes[meta.id] = freshLane(meta);
      return {
        ...initialRaceState,
        phase: "racing",
        raceId: event.raceId,
        baseline: event.baselineFailure,
        laneOrder: event.lanes.map((l) => l.id),
        lanes,
      };
    }
    case "lane:token":
      return updateLane(state, event.laneId, (lane) => ({
        ...(event.reasoning
          ? { reasoning: tail(lane.reasoning + event.chunk, MAX_REASONING_CHARS) }
          : { output: tail(lane.output + event.chunk, MAX_OUTPUT_CHARS) }),
        totalTokens: event.totalTokens,
        tokPerSec: event.tokPerSec,
      }));
    case "lane:testing":
      return updateLane(state, event.laneId, () => ({
        status: "testing",
        hypothesis: event.hypothesis,
        code: event.code,
        diff: event.diff,
        generationMs: event.generationMs,
        tokPerSec: event.tokPerSec,
      }));
    case "lane:result": {
      const next = updateLane(state, event.laneId, () => ({
        status: event.cancelled
          ? "cancelled"
          : event.error
            ? "error"
            : event.isWinner
              ? "winner"
              : event.passed
                ? "passed"
                : "failed",
        isWinner: event.isWinner,
        testDurationMs: event.testDurationMs,
        totalMs: event.totalMs,
        testsPassed: event.testsPassed,
        testsTotal: event.testsTotal,
        stdout: event.stdout,
        stderr: event.stderr,
        error: event.error ?? null,
      }));
      return event.isWinner ? { ...next, winner: event.laneId, ttgpMs: event.totalMs } : next;
    }
    case "escalation:start":
      return {
        ...state,
        phase: "escalating",
        escalation: {
          model: event.model,
          reason: event.reason,
          forced: event.forced,
          failedLanesCount: event.failedLanesCount,
          status: "streaming",
          output: "",
          reasoning: "",
          totalTokens: 0,
          tokPerSec: 0,
          elapsedMs: 0,
          hypothesis: null,
          code: null,
          diff: null,
          testDurationMs: null,
          totalMs: null,
          testsPassed: null,
          testsTotal: null,
          stdout: "",
          stderr: "",
          error: null,
          isWinner: false,
        },
      };
    case "escalation:token": {
      const esc = state.escalation;
      if (!esc) return state;
      return {
        ...state,
        escalation: {
          ...esc,
          ...(event.reasoning
            ? { reasoning: tail(esc.reasoning + event.chunk, MAX_REASONING_CHARS) }
            : { output: tail(esc.output + event.chunk, MAX_OUTPUT_CHARS) }),
          totalTokens: event.totalTokens,
          tokPerSec: event.tokPerSec,
          elapsedMs: event.elapsedMs,
        },
      };
    }
    case "escalation:result": {
      const esc = state.escalation;
      if (!esc) return state;
      return {
        ...state,
        escalation: {
          ...esc,
          status: event.passed ? "passed" : "failed",
          hypothesis: event.hypothesis,
          code: event.code || null,
          diff: event.diff || null,
          testDurationMs: event.testDurationMs,
          totalMs: event.totalMs,
          testsPassed: event.testsPassed,
          testsTotal: event.testsTotal,
          stdout: event.stdout,
          stderr: event.stderr,
          error: event.error ?? null,
        },
      };
    }
    case "race:complete":
      return {
        ...state,
        phase: "complete",
        complete: event,
        winner: event.winnerLaneId,
        ttgpMs: event.ttgpMs,
        escalation:
          state.escalation && event.winnerLaneId === "escalation"
            ? { ...state.escalation, isWinner: true }
            : state.escalation,
      };
    case "race:error":
      // A later race:complete (e.g. after a "no escalation model" error) moves the phase on again.
      return { ...state, phase: "error", error: { message: event.message, kind: event.kind } };
  }
}

export function raceReducer(state: RaceUIState, action: RaceAction): RaceUIState {
  switch (action.type) {
    case "reset":
      return initialRaceState;
    case "client-error":
      return { ...state, phase: "error", error: { message: action.message, kind: "runtime" } };
    case "event":
      return applyEvent(state, action.event);
  }
}

// ─── Derived telemetry ──────────────────────────────────────────────────────

export function liveAggregateTokPerSec(state: RaceUIState): number {
  if (state.complete) return state.complete.aggregateTokPerSec;
  let sum = 0;
  for (const id of state.laneOrder) {
    const lane = state.lanes[id];
    if (lane?.status === "streaming") sum += lane.tokPerSec;
  }
  return sum;
}

export function liveTotalTokens(state: RaceUIState): number {
  if (state.complete) return state.complete.totalTokens;
  let sum = state.escalation?.totalTokens ?? 0;
  for (const id of state.laneOrder) sum += state.lanes[id]?.totalTokens ?? 0;
  return sum;
}

export function routingTier(state: RaceUIState): RoutingTier {
  return state.escalation ? "closed-escalation" : "open-fast";
}

export function isRunning(state: RaceUIState): boolean {
  return state.phase === "racing" || state.phase === "escalating";
}
