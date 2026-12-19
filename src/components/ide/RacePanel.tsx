"use client";

import { BoostMark, FailMark, PassMark, ReplayMark, ReportMark, SpinnerMark, WinnerFlag } from "../icons";
import { fmtInt, fmtSeconds } from "@/lib/format";
import type { HistoryEntry } from "@/lib/history";
import { laneModelLabel } from "@/lib/lanes";
import { fmtUsd } from "@/lib/pricing";
import { isRunning, liveAggregateTokPerSec, type EscalationUIState, type RaceUIState, type UILaneState } from "@/lib/raceState";
import type { EscalationModelInfo, LaneId, LaneMeta, LaneStatus } from "@/lib/types";
import { useNow } from "../useNow";
import { HistoryPanel } from "./HistoryPanel";

export type Focus = { kind: "source" } | { kind: "tests" } | { kind: "lane"; id: LaneId } | { kind: "t2" };

interface Props {
  state: RaceUIState;
  metas: LaneMeta[];
  raceStartedAt: number | null;
  focus: Focus;
  fastModel: string;
  escalationInfo: EscalationModelInfo | null;
  onFocus: (focus: Focus) => void;
  /** Past races for this browser (optional: the replay page does not show history). */
  history?: HistoryEntry[];
  onClearHistory?: () => void;
  onExportReport?: () => void;
  onShareReplay?: () => void;
  /** Race options, shown inside the panel on phones (the title bar hides them below md). */
  stopOnFirstGreen?: boolean;
  forceEscalation?: boolean;
  onStopOnFirstGreenChange?: (next: boolean) => void;
  onForceEscalationChange?: (next: boolean) => void;
  controlsDisabled?: boolean;
}

function StatusMark({ status }: { status: LaneStatus | "idle" }) {
  switch (status) {
    case "streaming":
      return <span className="font-mono text-[10.5px] text-fast">writing</span>;
    case "testing":
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-closed">
          <SpinnerMark className="size-3 animate-spin" /> testing
        </span>
      );
    case "winner":
      return (
        <span className="inline-flex items-center gap-1 rounded-sm bg-pass px-1.5 font-mono text-[10.5px] font-semibold text-ink">
          <WinnerFlag className="size-3" /> winner
        </span>
      );
    case "passed":
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-pass">
          <PassMark className="size-3" /> pass
        </span>
      );
    case "cancelled":
      return (
        <span className="font-mono text-[10.5px] text-slate-500" title="Stopped early: another lane went green first">
          stopped
        </span>
      );
    case "failed":
    case "error":
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-fail">
          <FailMark className="size-3" /> {status === "error" ? "error" : "fail"}
        </span>
      );
    default:
      return <span className="font-mono text-[10.5px] text-slate-600">ready</span>;
  }
}

/** Last non-empty line of the stream: a one-line live preview of what the lane is writing. */
function lastLine(text: string): string {
  const lines = text.split("\n");
  for (let i = lines.length - 1; i >= 0; i--) if (lines[i].trim()) return lines[i].trim();
  return "";
}

interface Timing {
  gen: number;
  test: number;
}

function laneTiming(lane: UILaneState | undefined, elapsed: number): Timing {
  if (!lane) return { gen: 0, test: 0 };
  const gen = lane.generationMs ?? (lane.status === "streaming" ? elapsed : 0);
  const test = lane.testDurationMs ?? (lane.status === "testing" ? Math.max(0, elapsed - gen) : 0);
  return { gen, test };
}

function TimeBar({ timing, scale, tone }: { timing: Timing; scale: number; tone: "fast" | "closed" }) {
  const g = scale > 0 ? (timing.gen / scale) * 100 : 0;
  const t = scale > 0 ? (timing.test / scale) * 100 : 0;
  return (
    <div className="flex h-1 w-full overflow-hidden rounded-full bg-edge/70">
      <div className={`h-full ${tone === "fast" ? "bg-fast/80" : "bg-closed/80"}`} style={{ width: `${g}%` }} />
      <div className="h-full bg-slate-300/70" style={{ width: `${t}%` }} />
    </div>
  );
}

function Stat({ label, value, tone = "text-slate-100" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="min-w-0">
      <div className={`font-mono text-[17px] leading-none font-medium tabular ${tone}`}>{value}</div>
      <div className="mt-1.5 truncate text-[10.5px] text-slate-500">{label}</div>
    </div>
  );
}

export function RacePanel({
  state,
  metas,
  raceStartedAt,
  focus,
  fastModel,
  escalationInfo,
  onFocus,
  history = [],
  onClearHistory,
  onExportReport,
  onShareReplay,
  stopOnFirstGreen = false,
  forceEscalation = false,
  onStopOnFirstGreenChange,
  onForceEscalationChange,
  controlsDisabled = false,
}: Props) {
  const running = isRunning(state);
  const now = useNow(running);
  const elapsed = running && raceStartedAt !== null ? now - raceStartedAt : 0;
  const c = state.complete;

  const timings = metas.map((m) => laneTiming(state.lanes[m.id], elapsed));
  const scale = Math.max(1, ...timings.map((t) => t.gen + t.test));

  // Only a real first green patch gets a number; while lanes are still racing the slot stays "—"
  // so a ticking clock is never mistaken for a recorded result.
  const ttgp = state.ttgpMs !== null ? fmtSeconds(state.ttgpMs) : "—";
  const ttgpTone = state.ttgpMs !== null ? "text-pass" : running ? "text-slate-500" : "text-slate-100";
  const speedup = c && c.speedupFactor > 0 ? `${c.speedupFactor.toFixed(1)}×` : "—";
  const modelCount = new Set(metas.map((m) => m.model)).size;
  const stoppedCount = c?.stoppedLanes?.length ?? 0;

  return (
    <aside aria-label="Race" className="flex h-full min-h-0 flex-col">
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-edge px-4">
        <span className="text-[10.5px] font-semibold tracking-[0.14em] text-slate-500 uppercase">Race</span>
        <div className="flex items-center gap-1.5">
          <span
            className="mr-1 font-mono text-[10.5px] text-slate-500"
            title={[...new Set(metas.map((m) => m.model))].join("\n") || fastModel}
          >
            {metas.length} lanes · {modelCount} models
          </span>
          {onExportReport && (
          <button
            type="button"
            onClick={onExportReport}
            disabled={state.laneOrder.length === 0}
            title="Download a Markdown race report (lanes, models, timings, diffs, test output)"
            aria-label="Export race report"
            className="flex size-6 items-center justify-center rounded text-slate-500 hover:bg-edge/60 hover:text-slate-200 disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <ReportMark className="size-3.5" />
          </button>
          )}
          {onShareReplay && (
          <button
            type="button"
            onClick={onShareReplay}
            disabled={state.phase !== "complete"}
            title="Copy a read-only replay link for this race (the race is encoded in the link; nothing is uploaded)"
            aria-label="Copy replay link"
            className="flex size-6 items-center justify-center rounded text-slate-500 hover:bg-edge/60 hover:text-slate-200 disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <ReplayMark className="size-3.5" />
          </button>
          )}
        </div>
      </div>

      {onStopOnFirstGreenChange && onForceEscalationChange && (
        <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-1.5 border-b border-edge px-4 py-2.5 md:hidden">
          <label className="flex min-h-8 cursor-pointer items-center gap-2 text-[12.5px] text-slate-300 select-none">
            <input
              type="checkbox"
              className="size-4 accent-[var(--color-fast)]"
              checked={stopOnFirstGreen}
              disabled={controlsDisabled}
              onChange={(e) => onStopOnFirstGreenChange(e.target.checked)}
            />
            <WinnerFlag className="size-3.5 text-fast/80" /> Stop on first green
          </label>
          <label className="flex min-h-8 cursor-pointer items-center gap-2 text-[12.5px] text-slate-300 select-none">
            <input
              type="checkbox"
              className="size-4 accent-[var(--color-closed)]"
              checked={forceEscalation}
              disabled={controlsDisabled}
              onChange={(e) => onForceEscalationChange(e.target.checked)}
            />
            <BoostMark className="size-3.5 text-closed/80" /> Also run Tier 2
          </label>
        </div>
      )}

      <div className="grid shrink-0 grid-cols-3 gap-3 border-b border-edge px-4 py-3.5">
        <Stat label="first green patch" value={ttgp} tone={ttgpTone} />
        <Stat label="tok/s, all lanes" value={fmtInt(liveAggregateTokPerSec(state))} />
        <Stat label="vs sequential (est.)" value={speedup} />
      </div>

      {(c || stoppedCount > 0) && (
        <div className="shrink-0 space-y-1 border-b border-edge px-4 py-2 font-mono text-[10.5px] text-slate-500">
          <div className="flex items-center justify-between gap-2">
            <span title="Estimated from Fireworks list prices for the tokens each lane used">est. cost</span>
            <span className="text-slate-300 tabular">
              {fmtUsd(c?.estimatedCostUsd)}
              {c?.frontierEstimateUsd != null && (
                <span className="text-slate-500"> · vs 1 frontier run {fmtUsd(c.frontierEstimateUsd)} (est.)</span>
              )}
            </span>
          </div>
          {stoppedCount > 0 && (
            <div className="flex items-center justify-between gap-2 text-fast/80">
              <span>stop on first green</span>
              <span className="tabular">
                {stoppedCount} lane{stoppedCount === 1 ? "" : "s"} stopped · ≈{fmtInt(c?.estimatedTokensSaved)} tokens saved (est.)
              </span>
            </div>
          )}
        </div>
      )}

      <ol className="scroll-thin min-h-0 flex-1 overflow-y-auto">
        {metas.map((meta, i) => {
          const lane = state.lanes[meta.id];
          const status = lane?.status ?? "idle";
          const active = focus.kind === "lane" && focus.id === meta.id;
          const preview = lane?.error ?? lane?.hypothesis ?? (lane ? lastLine(lane.code ?? lane.output) || (lane.reasoning ? "thinking…" : "") : meta.strategy);
          return (
            <li key={meta.id}>
              <button
                type="button"
                disabled={!lane}
                onClick={() => onFocus({ kind: "lane", id: meta.id })}
                className={`w-full border-b border-l-2 border-b-edge/60 px-4 py-3 text-left transition-colors ${
                  active ? "border-l-fast bg-edge/50" : "border-l-transparent enabled:hover:bg-edge/25"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10.5px] text-slate-600">L{meta.index}</span>
                  <span className={`text-[13px] font-medium ${status === "winner" ? "text-pass" : "text-slate-200"}`}>{meta.name}</span>
                  <span className="ml-auto">
                    <StatusMark status={status} />
                  </span>
                </div>
                <div className="mt-2">
                  <TimeBar timing={timings[i]} scale={scale} tone="fast" />
                </div>
                <div className="mt-1.5 flex items-center gap-3 font-mono text-[10.5px] whitespace-nowrap text-slate-500 tabular">
                  <span className="min-w-0 truncate text-slate-400" title={meta.model}>
                    {laneModelLabel(meta.model)}
                  </span>
                  {lane && <span className="shrink-0">{fmtInt(lane.tokPerSec)} tok/s</span>}
                  {lane?.totalMs != null && <span className="shrink-0">{fmtSeconds(lane.totalMs)}</span>}
                  {lane?.testsTotal != null && lane.testsTotal > 0 && (
                    <span className={`ml-auto shrink-0 ${lane.testsPassed === lane.testsTotal ? "text-pass" : "text-fail"}`}>
                      {lane.testsPassed}/{lane.testsTotal} tests
                    </span>
                  )}
                </div>
                <p className={`mt-1 truncate text-[11.5px] ${lane?.error ? "text-fail" : lane ? "font-mono text-slate-400" : "text-slate-500"}`}>
                  {preview}
                </p>
              </button>
            </li>
          );
        })}
        <EscalationRow escalation={state.escalation} info={escalationInfo} active={focus.kind === "t2"} onFocus={() => onFocus({ kind: "t2" })} />
      </ol>

      {onClearHistory && (
        <div className="scroll-thin max-h-[230px] shrink-0 overflow-y-auto border-t border-edge max-md:hidden">
          <HistoryPanel history={history} onClear={onClearHistory} />
        </div>
      )}

      <div className="flex shrink-0 items-center gap-4 border-t border-edge px-4 py-2 font-mono text-[10px] text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-1 w-3 rounded-full bg-fast/80" /> writing
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-1 w-3 rounded-full bg-slate-300/70" /> tests
        </span>
        <span className="ml-auto">bars share one time scale</span>
      </div>
    </aside>
  );
}

function EscalationRow({
  escalation: e,
  info,
  active,
  onFocus,
}: {
  escalation: EscalationUIState | null;
  info: EscalationModelInfo | null;
  active: boolean;
  onFocus: () => void;
}) {
  const status: LaneStatus | "idle" = !e
    ? "idle"
    : e.status === "streaming"
      ? "streaming"
      : e.isWinner
        ? "winner"
        : e.status === "passed"
          ? "passed"
          : e.error
            ? "error"
            : "failed";
  return (
    <li>
      <button
        type="button"
        disabled={!e}
        onClick={onFocus}
        className={`w-full border-l-2 px-4 py-3 text-left transition-colors ${
          active ? "border-l-closed bg-closed/[0.07]" : "border-l-transparent enabled:hover:bg-edge/25"
        }`}
      >
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10.5px] text-closed/80">T2</span>
          <span className="text-[13px] font-medium text-slate-200">Escalation</span>
          <span className="ml-auto">
            {status === "streaming" ? <span className="font-mono text-[10.5px] text-closed">thinking</span> : <StatusMark status={status} />}
          </span>
        </div>
        <p className="mt-1 truncate font-mono text-[10.5px] text-slate-500">{info ? info.label : "no escalation model configured"}</p>
        <p className={`mt-1 truncate text-[11.5px] ${e?.error ? "text-fail" : "text-slate-500"}`}>
          {e
            ? (e.error ?? e.hypothesis ?? (e.code ? lastLine(e.code) : e.reasoning ? "reasoning over the failed lanes…" : e.reason))
            : "Runs only if all five lanes fail."}
        </p>
        {e && (
          <div className="mt-1.5 flex gap-3 font-mono text-[10.5px] text-slate-500 tabular">
            <span>{fmtInt(e.tokPerSec)} tok/s</span>
            <span>{fmtSeconds(e.totalMs ?? e.elapsedMs)}</span>
            {e.testsTotal != null && e.testsTotal > 0 && (
              <span className={`ml-auto ${e.testsPassed === e.testsTotal ? "text-pass" : "text-fail"}`}>
                {e.testsPassed}/{e.testsTotal} tests
              </span>
            )}
          </div>
        )}
      </button>
    </li>
  );
}
