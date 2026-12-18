"use client";

import { Code2 } from "lucide-react";
import type { Scenario } from "@/lib/types";

export const CUSTOM_ID = "custom";

const SHORT_LABEL: Record<string, string> = {
  "token-bucket": "Rate Limiter",
  "ledger-reconciler": "Ledger",
  "lru-stampede": "LRU Cache",
  "dag-scheduler": "DAG Scheduler",
};

const DIFFICULTY_DOT: Record<Scenario["difficulty"], string> = {
  hard: "bg-slate-400",
  gnarly: "bg-closed",
  brutal: "bg-fail",
};

interface Props {
  scenarios: Scenario[];
  selectedId: string;
  disabled: boolean;
  onSelect: (id: string) => void;
}

export function ScenarioPicker({ scenarios, selectedId, disabled, onSelect }: Props) {
  const pill = (active: boolean) =>
    `flex h-8 items-center gap-2 rounded-md border px-3 text-xs font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
      active
        ? "border-fast/60 bg-fast/10 text-fast"
        : "border-edge bg-panel text-slate-300 hover:border-edge-strong hover:text-slate-100"
    }`;
  return (
    <nav aria-label="Scenarios" className="flex flex-wrap items-center gap-1.5">
      {scenarios.map((s) => (
        <button
          key={s.id}
          type="button"
          disabled={disabled}
          onClick={() => onSelect(s.id)}
          className={pill(selectedId === s.id)}
          title={`${s.title} — ${s.subtitle}`}
          aria-pressed={selectedId === s.id}
        >
          <span className={`size-1.5 rounded-full ${DIFFICULTY_DOT[s.difficulty]}`} aria-hidden />
          {SHORT_LABEL[s.id] ?? s.title}
        </button>
      ))}
      <button
        type="button"
        disabled={disabled}
        onClick={() => onSelect(CUSTOM_ID)}
        className={pill(selectedId === CUSTOM_ID)}
        aria-pressed={selectedId === CUSTOM_ID}
      >
        <Code2 className="size-3.5" />
        Custom Code
      </button>
    </nav>
  );
}
