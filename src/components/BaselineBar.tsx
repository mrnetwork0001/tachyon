"use client";

import { ChevronDown, ChevronRight, CircleCheck, CircleX, FileDiff, Loader2 } from "lucide-react";
import { useState } from "react";
import { fmtSeconds } from "@/lib/format";
import type { SandboxResult } from "@/lib/types";

interface Props {
  result: SandboxResult | null;
  loading: boolean;
  error: string | null;
  patched: boolean;
  winnerLabel: string | null;
  onReviewWinner: () => void;
}

export function BaselineBar({ result, loading, error, patched, winnerLabel, onReviewWinner }: Props) {
  const [open, setOpen] = useState(false);
  const failing = result && !result.passed;
  const detail = result ? (result.passed ? result.stdout : result.failureSummary || result.stderr) : "";

  return (
    <section
      aria-label="Baseline test status"
      className={`overflow-hidden rounded-lg border bg-panel ${failing ? "border-fail/40" : result?.passed ? "border-pass/40" : "border-edge"}`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          disabled={!result}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-2 text-left disabled:cursor-default"
        >
          {result ? open ? <ChevronDown className="size-4 text-slate-500" /> : <ChevronRight className="size-4 text-slate-500" /> : null}
          {loading ? (
            <span className="inline-flex items-center gap-2 text-xs text-slate-400">
              <Loader2 className="size-3.5 animate-spin" /> Running baseline test suite in sandbox…
            </span>
          ) : error ? (
            <span className="text-xs text-fail">Baseline run failed: {error}</span>
          ) : result ? (
            <>
              {result.passed ? <CircleCheck className="size-4 shrink-0 text-pass" /> : <CircleX className="size-4 shrink-0 text-fail" />}
              <span className={`font-mono text-[11px] font-semibold tracking-wider ${result.passed ? "text-pass" : "text-fail"}`}>
                {result.passed ? (patched ? "PATCHED · ALL GREEN" : "BASELINE PASSING") : "BASELINE FAILING"}
              </span>
              <span className="font-mono text-[11px] text-slate-400 tabular">
                {result.testsPassed}/{result.testsTotal} tests passing · {fmtSeconds(result.durationMs, 3)} real run
              </span>
              {failing && (
                <span className="hidden truncate font-mono text-[11px] text-slate-500 md:inline">
                  {firstFailure(result.failureSummary)}
                </span>
              )}
            </>
          ) : (
            <span className="text-xs text-slate-500">Baseline not run yet.</span>
          )}
        </button>
        {winnerLabel && (
          <button
            type="button"
            onClick={onReviewWinner}
            className="inline-flex h-7 animate-pop items-center gap-1.5 rounded bg-pass px-2.5 text-xs font-semibold text-ink hover:bg-emerald-400"
          >
            <FileDiff className="size-3.5" /> Review winning patch · {winnerLabel}
          </button>
        )}
      </div>
      {open && result && (
        <pre className="scroll-thin max-h-64 overflow-auto border-t border-edge bg-panel-2 p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-slate-400">
          {detail.trim() || "(no output)"}
        </pre>
      )}
    </section>
  );
}

function firstFailure(summary: string): string {
  const line = summary.split("\n").find((l) => l.startsWith("✖ ") && !l.startsWith("✖ failing tests"));
  return line ? line.replace(/\s*\([\d.]+ms\)\s*$/, "") : "";
}
