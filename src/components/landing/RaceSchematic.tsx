// Illustrative diagram of how a race resolves (a loop, not live data). The real race lives at /app.
// Each lane runs its own strategy on its own Fireworks open-weight model.

import { FailMark } from "@/components/icons";
import { DEFAULT_LANE_MODELS, laneModelLabel } from "@/lib/lanes";
import type { LaneId } from "@/lib/types";

// One shared cycle so the loop stays in sync; lanes differ only in how fast they stream.
const CYCLE_S = 6;
const ROWS: { id: LaneId; name: string; ease: string; result: "fail" | "win" | "pass" }[] = [
  { id: "surgical", name: "Surgical", ease: "cubic-bezier(.5,.1,.6,1)", result: "fail" },
  { id: "structural", name: "Structural", ease: "cubic-bezier(.05,.9,.2,1)", result: "win" },
  { id: "defensive", name: "Defensive", ease: "cubic-bezier(.6,.05,.5,1)", result: "fail" },
  { id: "rewrite", name: "Rewrite", ease: "cubic-bezier(.8,0,.6,1)", result: "pass" },
  { id: "contrarian", name: "Contrarian", ease: "cubic-bezier(.4,.2,.7,1)", result: "fail" },
];

/** Compact label for the narrow schematic column, e.g. "DeepSeek 1214". */
function shortLabel(model: string): string {
  return laneModelLabel(model).replace("DeepSeek V4.1 Flash ", "DeepSeek ");
}

const RESULT = {
  win: { label: "WINNER", className: "bg-pass text-ink" },
  pass: { label: "PASS", className: "border border-pass/50 text-pass" },
  fail: { label: "FAIL", className: "border border-fail/50 text-fail" },
} as const;

export function RaceSchematic() {
  return (
    <figure className="relative overflow-hidden rounded-xl border border-edge bg-panel shadow-[0_30px_80px_-40px_rgba(0,0,0,0.9)]">
      <div className="race-scan" aria-hidden />
      <div className="flex items-center justify-between border-b border-edge px-4 py-2.5">
        <div className="flex items-center gap-2 font-mono text-[11px] text-slate-400">
          <span className="size-1.5 rounded-full bg-fast" />
          race log · 5 strategies · 4 models · real sandbox
        </div>
        <span className="font-mono text-[10px] tracking-[0.14em] text-slate-600 uppercase">illustrative</span>
      </div>

      <div className="flex items-center gap-2 border-b border-edge bg-fail/[0.06] px-4 py-2 font-mono text-[11px] text-fail">
        <FailMark className="size-3 shrink-0" /> baseline 1/6 passing · burst grants 10 of capacity 5
      </div>

      <ul className="space-y-3.5 px-4 py-4">
        {ROWS.map((row, i) => {
          const result = RESULT[row.result];
          const barColor = row.result === "fail" ? "bg-fail/70" : "bg-pass";
          return (
            <li key={row.id} className="grid grid-cols-[140px_1fr_64px] items-center gap-3">
              <span className="min-w-0 font-mono text-[11px] text-slate-400">
                <span className="block truncate">
                  <span className="text-slate-600">L{i + 1} </span>
                  {row.name}
                </span>
                <span className="block truncate text-[10px] text-slate-600" title={DEFAULT_LANE_MODELS[row.id]}>
                  {shortLabel(DEFAULT_LANE_MODELS[row.id])}
                </span>
              </span>
              <div className="relative h-2 overflow-hidden rounded-full bg-edge">
                <div
                  className="absolute inset-y-0 left-0 w-full rounded-full bg-fast"
                  style={{ animation: `lane-fill ${CYCLE_S}s ${row.ease} infinite` }}
                />
                <div
                  className={`absolute inset-0 rounded-full ${barColor}`}
                  style={{ animation: `lane-result ${CYCLE_S}s linear infinite` }}
                />
              </div>
              <span
                className={`stamp justify-self-end rounded px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider ${result.className}`}
                style={{ animation: `lane-result ${CYCLE_S}s linear infinite` }}
              >
                {result.label}
              </span>
            </li>
          );
        })}
      </ul>

      <figcaption className="flex items-center justify-between border-t border-edge px-4 py-2.5 font-mono text-[11px] text-slate-500">
        <span>first verified green patch wins</span>
        <span className="text-closed">all fail → Tier 2 escalation</span>
      </figcaption>
    </figure>
  );
}
