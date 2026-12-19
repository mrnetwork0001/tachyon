"use client";

import { ClearMark, HistoryMark } from "../icons";
import { fmtInt, fmtSeconds } from "@/lib/format";
import type { HistoryEntry } from "@/lib/history";

export interface HistoryPanelProps {
  history: HistoryEntry[];
  onClear: () => void;
}

const SPARK_MAX = 12;
const LIST_MAX = 5;

const VB_W = 300;
const VB_H = 34;
const PAD_X = 4;
const PAD_TOP = 5;
const PAD_BOTTOM = 6;

interface Pt {
  x: number;
  y: number;
  ms: number;
}

/** ttgpMs sparkline points, oldest left → newest right, nulls skipped. */
function sparkPoints(history: HistoryEntry[]): Pt[] {
  const recent = history.slice(0, SPARK_MAX).reverse();
  const values = recent.map((e) => e.ttgpMs).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (values.length === 0) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  const lo = PAD_TOP;
  const hi = VB_H - PAD_BOTTOM;
  const mid = (lo + hi) / 2;
  const n = values.length;
  return values.map((ms, i) => ({
    ms,
    x: n === 1 ? VB_W / 2 : PAD_X + (i * (VB_W - PAD_X * 2)) / (n - 1),
    y: span === 0 ? mid : hi - ((ms - min) / span) * (hi - lo),
  }));
}

function Sparkline({ history }: { history: HistoryEntry[] }) {
  const pts = sparkPoints(history);
  const line = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  return (
    <svg
      viewBox={`0 0 ${VB_W} ${VB_H}`}
      width="100%"
      height={VB_H}
      role="img"
      aria-label="Time to first green patch across recent races"
      className="block overflow-visible"
    >
      <line x1={0} y1={VB_H - 1} x2={VB_W} y2={VB_H - 1} className="text-edge-strong" stroke="currentColor" strokeWidth={1} />
      {pts.length > 1 && (
        <path d={line} fill="none" className="text-fast" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      )}
      {pts.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={1.9} className="text-fast" fill="currentColor" />
      ))}
    </svg>
  );
}

function winnerTone(winner: string): string {
  if (winner === "none") return "text-slate-500";
  if (winner === "Tier 2") return "text-closed";
  return "text-fast";
}

function speedupLabel(factor: number): string {
  return Number.isFinite(factor) && factor > 0 ? `${factor.toFixed(1)}×` : "—";
}

export function HistoryPanel({ history, onClear }: HistoryPanelProps) {
  const latest = history[0];
  const rows = history.slice(0, LIST_MAX);

  return (
    <section aria-label="Past races" className="shrink-0 border-t border-edge bg-panel">
      <div className="flex h-8 items-center gap-1.5 px-4">
        <HistoryMark className="size-3 text-slate-500" aria-hidden />
        <span className="text-[10.5px] font-semibold tracking-[0.14em] text-slate-500 uppercase">Past races</span>
        <span className="font-mono text-[10.5px] text-slate-600 tabular">{history.length}</span>
        {history.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="ml-auto inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 font-mono text-[10.5px] text-slate-500 transition-colors hover:bg-edge/50 hover:text-slate-200"
          >
            <ClearMark className="size-3" aria-hidden />
            Clear
          </button>
        )}
      </div>

      {history.length === 0 ? (
        <p className="px-4 pb-3 text-[11.5px] text-slate-500">Finished races are kept in this browser.</p>
      ) : (
        <>
          <div className="px-4 pb-2">
            <Sparkline history={history} />
            <div className="mt-1 flex items-baseline gap-2 font-mono text-[10.5px] text-slate-500 tabular">
              <span>latest TTGP</span>
              <span className={latest.ttgpMs !== null ? "text-pass" : "text-slate-500"}>{fmtSeconds(latest.ttgpMs)}</span>
            </div>
          </div>
          <ul>
            {rows.map((e) => (
              <li key={e.id} className="border-t border-edge/60 px-4 py-2" title={`${e.scenarioTitle} · ${e.filename}`}>
                <div className="flex items-center gap-2">
                  <span className="min-w-0 truncate text-[11.5px] text-slate-200">{e.scenarioTitle}</span>
                  <span className={`ml-auto shrink-0 font-mono text-[10.5px] ${winnerTone(e.winner)}`}>{e.winner}</span>
                </div>
                <div className="mt-1 flex items-center gap-3 font-mono text-[10.5px] text-slate-500 tabular">
                  <span className={e.ttgpMs !== null ? "text-pass" : ""}>{fmtSeconds(e.ttgpMs)}</span>
                  <span>{fmtInt(e.aggregateTokPerSec)} tok/s</span>
                  <span className="ml-auto">{speedupLabel(e.speedupFactor)}</span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
