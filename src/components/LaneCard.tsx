"use client";

import { FileDiff, ScrollText, Trophy } from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";
import { fmtInt, fmtSeconds } from "@/lib/format";
import type { UILaneState } from "@/lib/raceState";
import type { LaneMeta, LaneStatus } from "@/lib/types";
import { StatusPill } from "./StatusPill";

/** tok/s at which the meter is full. */
const METER_FULL_TOK_S = 1500;

const ACCENT: Record<LaneStatus, string> = {
  idle: "bg-edge",
  streaming: "bg-fast",
  testing: "bg-closed",
  winner: "bg-pass",
  passed: "bg-pass",
  failed: "bg-fail",
  error: "bg-fail",
};

interface Props {
  meta: LaneMeta;
  lane: UILaneState | undefined;
  onOpenDiff: (laneId: LaneMeta["id"]) => void;
}

function LaneCardImpl({ meta, lane, onOpenDiff }: Props) {
  const status: LaneStatus = lane?.status ?? "idle";
  const [showLog, setShowLog] = useState(false);
  const scrollRef = useRef<HTMLPreElement>(null);

  const streamText = lane?.code ?? lane?.output ?? "";
  const reasoningOnly = !!lane && !lane.output && !!lane.reasoning;

  useEffect(() => {
    if (status === "streaming" && scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [streamText, lane?.reasoning, status]);

  useEffect(() => {
    if (!lane) setShowLog(false);
  }, [lane]);

  const isWinner = status === "winner";
  const meterPct = Math.min(100, ((lane?.tokPerSec ?? 0) / METER_FULL_TOK_S) * 100);
  const hasResult = lane && lane.totalMs !== null;
  const logText = lane ? [lane.error, lane.stdout, lane.stderr].filter(Boolean).join("\n\n").trim() : "";

  return (
    <article
      aria-label={`Lane ${meta.index}: ${meta.name}`}
      className={`relative flex min-w-0 flex-col overflow-hidden rounded-lg border bg-panel transition-colors ${
        isWinner ? "animate-winner-glow border-pass" : status === "failed" || status === "error" ? "border-fail/30" : "border-edge"
      }`}
    >
      {/* status accent bar */}
      <div className={`relative h-0.5 overflow-hidden ${ACCENT[status]}`}>
        {status === "streaming" && <div className="absolute inset-y-0 w-1/3 animate-scan bg-white/70" />}
      </div>

      <header className="flex items-start justify-between gap-2 px-3 pt-2.5">
        <div className="min-w-0">
          <div className="flex items-baseline gap-1.5">
            <span className="font-mono text-[10px] text-slate-500">L{meta.index}</span>
            <h3 className="truncate text-sm font-semibold text-slate-100">{meta.name}</h3>
            <span className="font-mono text-[10px] text-slate-600">t={meta.temperature}</span>
          </div>
          <p className="truncate text-[11px] text-slate-500" title={meta.strategy}>
            {meta.strategy}
          </p>
        </div>
        <StatusPill status={status} />
      </header>

      {isWinner && (
        <div className="mx-3 mt-2 flex animate-pop items-center justify-center gap-1.5 rounded bg-pass py-1 font-mono text-[11px] font-bold tracking-wide text-ink">
          <Trophy className="size-3.5" />
          #1 WINNER — {fmtSeconds(lane?.totalMs)}
        </div>
      )}

      {/* tok/s meter */}
      <div className="flex items-center gap-2 px-3 pt-2">
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-edge">
          <div
            className={`h-full rounded-full transition-[width] duration-200 ${status === "streaming" ? "bg-fast" : "bg-slate-600"}`}
            style={{ width: `${meterPct}%` }}
          />
        </div>
        <span className="w-[88px] text-right font-mono text-[11px] text-slate-300 tabular">
          {fmtInt(lane?.tokPerSec ?? 0)} <span className="text-slate-500">tok/s</span>
        </span>
      </div>

      {/* live code / log pane */}
      <div className={`relative mx-3 mt-2 overflow-hidden ${isWinner ? "h-[180px]" : "h-52"} rounded border border-edge bg-panel-2`}>
        {showLog ? (
          <pre className="scroll-thin h-full overflow-auto p-2 font-mono text-[10.5px] leading-relaxed whitespace-pre-wrap text-slate-400">
            {logText || "No test output yet."}
          </pre>
        ) : (
          <pre
            ref={scrollRef}
            className="scroll-thin h-full overflow-auto p-2 font-mono text-[10.5px] leading-relaxed whitespace-pre text-slate-300"
          >
            {!lane && <span className="text-slate-600">Waiting for launch…</span>}
            {reasoningOnly && <span className="whitespace-pre-wrap text-slate-500 italic">{lane.reasoning}</span>}
            {lane && !reasoningOnly && streamText}
            {status === "streaming" && <span className="animate-blink text-fast">▋</span>}
          </pre>
        )}
      </div>

      {/* hypothesis + result */}
      <div className="flex min-h-[64px] flex-col gap-1 px-3 pt-2">
        <p className="line-clamp-2 text-[11px] leading-snug text-slate-400" title={lane?.hypothesis ?? undefined}>
          {lane?.error ? (
            <span className="text-fail">{lane.error}</span>
          ) : lane?.hypothesis ? (
            <>
              <span className="font-mono text-[10px] text-slate-500">HYPOTHESIS </span>
              {lane.hypothesis}
            </>
          ) : (
            <span className="text-slate-600">{lane ? "Generating patch…" : "—"}</span>
          )}
        </p>
        <div className="flex flex-wrap gap-x-3 font-mono text-[10.5px] text-slate-500 tabular">
          <span>{fmtInt(lane?.totalTokens ?? 0)} tok</span>
          <span>gen {fmtSeconds(lane?.generationMs)}</span>
          <span>test {fmtSeconds(lane?.testDurationMs ?? null)}</span>
          {hasResult && lane.testsTotal !== null && lane.testsTotal > 0 && (
            <span className={lane.testsPassed === lane.testsTotal ? "text-pass" : "text-fail"}>
              {lane.testsPassed}/{lane.testsTotal} tests
            </span>
          )}
        </div>
      </div>

      <footer className="mt-auto flex gap-1.5 px-3 pt-2 pb-3">
        <button
          type="button"
          disabled={!lane}
          onClick={() => setShowLog((v) => !v)}
          aria-pressed={showLog}
          className="inline-flex h-7 items-center gap-1 rounded border border-edge px-2 text-[11px] text-slate-300 hover:border-edge-strong hover:text-slate-100 disabled:opacity-40"
        >
          <ScrollText className="size-3.5" />
          {showLog ? "Code" : "Test log"}
        </button>
        <button
          type="button"
          disabled={!lane?.diff}
          onClick={() => onOpenDiff(meta.id)}
          className={`inline-flex h-7 items-center gap-1 rounded border px-2 text-[11px] disabled:opacity-40 ${
            isWinner
              ? "border-pass/60 bg-pass/10 text-pass hover:bg-pass/20"
              : "border-edge text-slate-300 hover:border-edge-strong hover:text-slate-100"
          }`}
        >
          <FileDiff className="size-3.5" />
          Diff
        </button>
      </footer>
    </article>
  );
}

export const LaneCard = memo(LaneCardImpl);
