"use client";

// First-run guide: what Tachyon does, the four steps, and what each lane is for.
// Opens once on a new browser (localStorage "tachyon.guide") and from the Guide button.

import { useEffect } from "react";
import { FailMark, WinnerFlag } from "./icons";
import { DEFAULT_LANE_MODELS, LANE_SPECS, laneModelLabel } from "@/lib/lanes";

interface Props {
  open: boolean;
  onClose: () => void;
}

const STEPS = [
  { n: "01", title: "Pick a bug — or paste your own", body: "Tachyon runs the suite once in the sandbox to capture the real baseline failure." },
  { n: "02", title: "Press Run race (⌘↵)", body: "Five lanes write complete fixes in parallel. Each lane has a different debugging strategy and its own Fireworks ultra-fast open-weight model." },
  { n: "03", title: "The real tests decide", body: "Every patch runs against the real test suite in a fresh sandbox with an 8-second limit. The first patch that passes is flagged winner." },
  { n: "04", title: "Review, apply, re-verify ×3", body: "Read the winning diff, apply it, and Tachyon runs the patched file in three fresh sandboxes to prove the fix is stable. If all five fail, Tier 2 escalation takes over." },
];

export function GuideModal({ open, onClose }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="How Tachyon works"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm max-md:p-0"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl animate-pop flex-col overflow-hidden rounded-lg border border-edge-strong bg-panel shadow-2xl max-md:h-dvh max-md:max-h-none max-md:rounded-none max-md:border-0">
        <header className="flex items-start justify-between gap-3 border-b border-edge px-5 py-4">
          <div>
            <p className="font-mono text-[10.5px] tracking-[0.16em] text-fast uppercase">Guide</p>
            <h2 className="mt-1 text-lg font-semibold text-slate-100">How Tachyon works</h2>
            <p className="mt-1 text-[13px] text-slate-400">A failing test suite goes in. A verified patch comes out.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close guide" className="rounded p-1 text-slate-400 hover:bg-edge hover:text-slate-100">
            <FailMark className="size-4" />
          </button>
        </header>

        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <ol className="grid gap-3 sm:grid-cols-2">
            {STEPS.map((s) => (
              <li key={s.n} className="rounded-lg border border-edge bg-ink/60 p-3.5">
                <span className="font-mono text-[11px] text-fast">{s.n}</span>
                <h3 className="mt-1 text-[13.5px] font-semibold text-slate-100">{s.title}</h3>
                <p className="mt-1 text-[12.5px] leading-relaxed text-slate-400">{s.body}</p>
              </li>
            ))}
          </ol>

          <h3 className="mt-5 font-mono text-[10.5px] tracking-[0.14em] text-slate-500 uppercase">What each lane is for</h3>
          <ul className="mt-2 divide-y divide-edge/70 rounded-lg border border-edge bg-ink/60">
            {LANE_SPECS.map((lane, i) => (
              <li key={lane.id} className="flex gap-3 px-3.5 py-2.5">
                <span className="w-5 shrink-0 font-mono text-[11px] text-slate-600">L{i + 1}</span>
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-slate-100">
                    {lane.name} <span className="font-mono text-[10.5px] font-normal text-slate-500">· {laneModelLabel(DEFAULT_LANE_MODELS[lane.id])}</span>
                  </p>
                  <p className="text-[12.5px] text-slate-400">{lane.strategy}</p>
                </div>
              </li>
            ))}
          </ul>

          <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[10.5px] text-slate-500">
            <span><span className="text-slate-300">⌘↵</span> run race</span>
            <span><span className="text-slate-300">⌘B</span> sidebar</span>
            <span><span className="text-slate-300">Stop on first green</span> cancels slower lanes</span>
          </p>
        </div>

        <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-edge px-5 py-3">
          <span className="inline-flex items-center gap-1.5 text-[11.5px] text-slate-500">
            <WinnerFlag className="size-3.5 text-pass" /> Every PASS / FAIL badge is a real sandbox run.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 shrink-0 items-center rounded bg-fast px-4 text-xs font-semibold text-ink hover:bg-cyan-300"
          >
            Got it
          </button>
        </footer>
      </div>
    </div>
  );
}
