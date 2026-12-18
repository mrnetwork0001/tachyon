"use client";

import { AlertTriangle, FileDiff, Loader2, ShieldCheck, ShieldX, Trophy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { fmtInt, fmtSeconds } from "@/lib/format";
import type { EscalationUIState } from "@/lib/raceState";

interface Props {
  escalation: EscalationUIState;
  onOpenDiff: () => void;
}

export function EscalationBanner({ escalation: e, onOpenDiff }: Props) {
  const [showLog, setShowLog] = useState(false);
  const scrollRef = useRef<HTMLPreElement>(null);
  const streaming = e.status === "streaming";

  useEffect(() => {
    if (streaming && scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [e.output, e.reasoning, streaming]);

  const isFallback = e.model.provider === "fireworks-fallback";
  const text = e.code ?? e.output;
  const logText = [e.error, e.stdout, e.stderr].filter(Boolean).join("\n\n").trim();

  return (
    <section
      aria-label="Tier 2 closed-model escalation"
      className={`animate-pop overflow-hidden rounded-lg border bg-panel ${
        e.isWinner ? "animate-winner-glow border-pass" : "border-closed/60"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-closed/30 bg-closed/[0.07] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <AlertTriangle className="size-4 shrink-0 text-closed" />
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-closed">
              Tier 2 · {isFallback ? "Escalation (Fireworks fallback)" : "Closed Frontier Escalation"}
              {e.forced && <span className="ml-2 rounded border border-closed/40 px-1 font-mono text-[10px]">DEMO · FORCED</span>}
            </h2>
            <p className="truncate text-xs text-slate-400">{e.reason}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 font-mono text-[11px] text-slate-400 tabular">
          <span className="rounded border border-closed/40 px-1.5 py-0.5 text-closed">{e.model.label}</span>
          <span>{fmtInt(e.tokPerSec)} tok/s</span>
          <span>{fmtInt(e.totalTokens)} tok</span>
          <span>{fmtSeconds(e.totalMs ?? e.elapsedMs)}</span>
          {streaming ? (
            <span className="inline-flex items-center gap-1 text-closed">
              <Loader2 className="size-3 animate-spin" /> SYNTHESIZING
            </span>
          ) : e.isWinner ? (
            <span className="inline-flex items-center gap-1 rounded bg-pass px-1.5 py-0.5 font-bold text-ink">
              <Trophy className="size-3" /> WINNER
            </span>
          ) : e.status === "passed" ? (
            <span className="inline-flex items-center gap-1 text-pass">
              <ShieldCheck className="size-3.5" /> PASSED {e.testsPassed}/{e.testsTotal}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-fail">
              <ShieldX className="size-3.5" /> FAILED{e.testsTotal ? ` ${e.testsPassed}/${e.testsTotal}` : ""}
            </span>
          )}
        </div>
      </div>

      <div className="grid gap-3 p-3 lg:grid-cols-[1fr_auto]">
        <pre
          ref={scrollRef}
          className="scroll-thin h-44 overflow-auto rounded border border-edge bg-panel-2 p-2 font-mono text-[10.5px] leading-relaxed whitespace-pre text-slate-300"
        >
          {showLog ? (
            <span className="whitespace-pre-wrap text-slate-400">{logText || "No test output yet."}</span>
          ) : (
            <>
              {e.reasoning && !text && (
                <span className="whitespace-pre-wrap text-slate-500 italic">{e.reasoning}</span>
              )}
              {text}
              {streaming && <span className="animate-blink text-closed">▋</span>}
            </>
          )}
        </pre>
        <div className="flex flex-row gap-2 lg:w-56 lg:flex-col">
          <p className="line-clamp-4 text-[11px] text-slate-400">
            {e.error ? (
              <span className="text-fail">{e.error}</span>
            ) : e.hypothesis ? (
              <>
                <span className="font-mono text-[10px] text-slate-500">HYPOTHESIS </span>
                {e.hypothesis}
              </>
            ) : (
              `Bundled ${e.failedLanesCount} failed lane diffs + their real sandbox traces for a deep fix.`
            )}
          </p>
          <div className="mt-auto flex gap-1.5">
            <button
              type="button"
              onClick={() => setShowLog((v) => !v)}
              disabled={streaming}
              className="inline-flex h-7 items-center rounded border border-edge px-2 text-[11px] text-slate-300 hover:border-edge-strong disabled:opacity-40"
            >
              {showLog ? "Code" : "Test log"}
            </button>
            <button
              type="button"
              onClick={onOpenDiff}
              disabled={!e.diff}
              className="inline-flex h-7 items-center gap-1 rounded border border-closed/50 px-2 text-[11px] text-closed hover:bg-closed/10 disabled:opacity-40"
            >
              <FileDiff className="size-3.5" /> Diff
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
