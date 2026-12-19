// Race history persisted in localStorage (client-safe, no Node imports).
// Pure helpers so the shape and ordering can be unit-tested in Node.

import type { RaceUIState } from "./raceState";
import type { LaneId } from "./types";

export interface HistoryEntry {
  id: string; // crypto.randomUUID()
  at: number; // epoch ms
  scenarioTitle: string;
  filename: string;
  winner: string; // e.g. "L1 Surgical", "Tier 2", or "none"
  ttgpMs: number | null; // measured
  aggregateTokPerSec: number; // measured
  speedupFactor: number; // est.
  totalTokens: number;
  estimatedCostUsd: number | null;
  stopOnFirstGreen: boolean;
  stoppedCount: number;
}

export const HISTORY_KEY = "tachyon.history";
export const HISTORY_MAX = 24;

function makeId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  } catch {
    // fall through to the non-crypto id
  }
  return `h-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function finiteOr(n: unknown, fallback: number): number {
  return typeof n === "number" && Number.isFinite(n) ? n : fallback;
}

function winnerLabel(state: RaceUIState, winnerLaneId: LaneId | "escalation" | null): string {
  if (winnerLaneId === null) return "none";
  if (winnerLaneId === "escalation") return "Tier 2";
  const lane = state.lanes[winnerLaneId];
  return lane ? `L${lane.index} ${lane.name}` : winnerLaneId;
}

export function entryFromState(
  state: RaceUIState,
  scenarioTitle: string,
  filename: string,
  now: number = Date.now(),
): HistoryEntry | null {
  const c = state.complete;
  if (!c) return null;

  const stoppedCount = c.stoppedLanes?.length ?? 0;
  // RaceCompleteEvent has no stopOnFirstGreen flag; read it defensively if a future event adds one.
  const explicitStop = (c as { stopOnFirstGreen?: boolean }).stopOnFirstGreen;
  const stopOnFirstGreen = explicitStop === true || stoppedCount > 0;

  return {
    id: makeId(),
    at: finiteOr(now, Date.now()),
    scenarioTitle,
    filename,
    winner: winnerLabel(state, c.winnerLaneId),
    ttgpMs: typeof c.ttgpMs === "number" && Number.isFinite(c.ttgpMs) ? c.ttgpMs : null,
    aggregateTokPerSec: finiteOr(c.aggregateTokPerSec, 0),
    speedupFactor: finiteOr(c.speedupFactor, 0),
    totalTokens: finiteOr(c.totalTokens, 0),
    estimatedCostUsd:
      typeof c.estimatedCostUsd === "number" && Number.isFinite(c.estimatedCostUsd) ? c.estimatedCostUsd : null,
    stopOnFirstGreen,
    stoppedCount,
  };
}

/** Loose shape validation for values read back from storage. */
function parseEntry(raw: unknown): HistoryEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || typeof r.at !== "number" || !Number.isFinite(r.at)) return null;
  if (typeof r.scenarioTitle !== "string" || typeof r.filename !== "string" || typeof r.winner !== "string") return null;
  return {
    id: r.id,
    at: r.at,
    scenarioTitle: r.scenarioTitle,
    filename: r.filename,
    winner: r.winner,
    ttgpMs: typeof r.ttgpMs === "number" && Number.isFinite(r.ttgpMs) ? r.ttgpMs : null,
    aggregateTokPerSec: finiteOr(r.aggregateTokPerSec, 0),
    speedupFactor: finiteOr(r.speedupFactor, 0),
    totalTokens: finiteOr(r.totalTokens, 0),
    estimatedCostUsd:
      typeof r.estimatedCostUsd === "number" && Number.isFinite(r.estimatedCostUsd) ? r.estimatedCostUsd : null,
    stopOnFirstGreen: r.stopOnFirstGreen === true,
    stoppedCount: finiteOr(r.stoppedCount, 0),
  };
}

export function loadHistory(): HistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: HistoryEntry[] = [];
    for (const item of parsed) {
      const entry = parseEntry(item);
      if (entry) out.push(entry);
      if (out.length >= HISTORY_MAX) break;
    }
    return out;
  } catch {
    return [];
  }
}

export function saveHistory(list: HistoryEntry[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, HISTORY_MAX)));
  } catch {
    // quota exceeded or storage blocked: history is best-effort
  }
}

export function addHistoryEntry(entry: HistoryEntry): HistoryEntry[] {
  const next = [entry, ...loadHistory()].slice(0, HISTORY_MAX);
  saveHistory(next);
  return next;
}

export function clearHistory(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(HISTORY_KEY);
  } catch {
    // storage blocked: nothing to clear
  }
}
