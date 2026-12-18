"use client";

import { Gauge, Route, Split, Timer } from "lucide-react";
import { fmtInt, fmtSeconds, shortModel } from "@/lib/format";
import { isRunning, liveAggregateTokPerSec, liveTotalTokens, routingTier, type RaceUIState } from "@/lib/raceState";
import type { EscalationModelInfo } from "@/lib/types";
import { useNow } from "./useNow";

interface Props {
  state: RaceUIState;
  raceStartedAt: number | null;
  fastModel: string;
  escalationInfo: EscalationModelInfo | null;
}

function Kpi({
  icon,
  label,
  value,
  unit,
  sub,
  tone = "slate",
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  unit?: string;
  sub: React.ReactNode;
  tone?: "slate" | "fast" | "pass" | "closed";
}) {
  const toneClass = {
    slate: "text-slate-100",
    fast: "text-fast",
    pass: "text-pass",
    closed: "text-closed",
  }[tone];
  return (
    <div className="flex min-w-0 flex-col justify-between gap-1 border-edge bg-panel px-4 py-3 not-last:border-r">
      <div className="flex items-center gap-1.5 text-[11px] font-medium tracking-wider text-slate-500 uppercase">
        {icon}
        {label}
      </div>
      <div className={`font-mono text-2xl leading-none font-semibold tabular ${toneClass}`}>
        {value}
        {unit && <span className="ml-1 text-sm font-normal text-slate-500">{unit}</span>}
      </div>
      <div className="truncate font-mono text-[11px] text-slate-500">{sub}</div>
    </div>
  );
}

export function TelemetryBar({ state, raceStartedAt, fastModel, escalationInfo }: Props) {
  const running = isRunning(state);
  const now = useNow(running && state.ttgpMs === null);
  const tokPerSec = liveAggregateTokPerSec(state);
  const totalTokens = liveTotalTokens(state);
  const tier = routingTier(state);
  const c = state.complete;

  let ttgpValue = "—";
  let ttgpSub: React.ReactNode = "time to first green patch";
  let ttgpTone: "slate" | "pass" | "fast" = "slate";
  if (state.ttgpMs !== null) {
    ttgpValue = fmtSeconds(state.ttgpMs);
    ttgpTone = "pass";
    ttgpSub = state.winner === "escalation" ? "won by Tier 2 escalation" : `won by lane · ${state.winner}`;
  } else if (running && raceStartedAt !== null) {
    ttgpValue = fmtSeconds(now - raceStartedAt);
    ttgpTone = "fast";
    ttgpSub = "racing… no green patch yet";
  } else if (c) {
    ttgpSub = "no verified green patch";
  }

  const speedup = c && c.speedupFactor > 0 ? c.speedupFactor.toFixed(1) : "—";

  return (
    <section aria-label="Race telemetry" className="grid grid-cols-2 overflow-hidden rounded-lg border border-edge lg:grid-cols-4">
      <Kpi
        icon={<Gauge className="size-3.5" />}
        label="Aggregate speed"
        value={fmtInt(tokPerSec)}
        unit="tok/s"
        tone={running ? "fast" : "slate"}
        sub={`${fmtInt(totalTokens)} tokens · ${c ? "measured over race" : "sum of streaming lanes"}`}
      />
      <Kpi icon={<Timer className="size-3.5" />} label="TTGP" value={ttgpValue} tone={ttgpTone} sub={ttgpSub} />
      <Kpi
        icon={<Split className="size-3.5" />}
        label="Speedup vs sequential (est.)"
        value={speedup}
        unit={speedup === "—" ? undefined : "× faster"}
        tone={speedup === "—" ? "slate" : "pass"}
        sub={c ? `${fmtSeconds(c.sequentialEstimateMs)} sequential → ${fmtSeconds(c.parallelWallMs)} parallel` : "Σ lane time ÷ parallel wall time"}
      />
      <Kpi
        icon={<Route className="size-3.5" />}
        label="Active routing tier"
        value={tier === "open-fast" ? "Open Ultra-Fast" : "Closed Escalation"}
        unit={tier === "open-fast" ? "(5×)" : undefined}
        tone={tier === "open-fast" ? "fast" : "closed"}
        sub={
          tier === "open-fast"
            ? `${shortModel(fastModel)} × 5 lanes`
            : (state.escalation?.model.label ?? escalationInfo?.label ?? "escalation")
        }
      />
    </section>
  );
}
