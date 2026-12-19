"use client";

import { FileCodeMark, FilePlusMark } from "../icons";
import type { Scenario } from "@/lib/types";

export const CUSTOM_ID = "custom";

const DIFFICULTY_DOT = {
  hard: "bg-slate-400",
  gnarly: "bg-closed",
  brutal: "bg-fail",
} as const;

interface Props {
  scenarios: Scenario[];
  selectedId: string;
  disabled: boolean;
  /** Last baseline result per scenario id, if one has been run. */
  baselines: Record<string, { passed: number; total: number } | undefined>;
  patched: Record<string, boolean>;
  onSelect: (id: string) => void;
  /** Collapsed: a slim rail of file icons. */
  collapsed?: boolean;
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <div className="px-4 pt-4 pb-1.5 text-[10.5px] font-semibold tracking-[0.14em] text-slate-500 uppercase">{children}</div>;
}

export function Explorer({ scenarios, selectedId, disabled, baselines, patched, onSelect, collapsed = false }: Props) {
  if (collapsed) {
    const railItem = (active: boolean) =>
      `relative flex h-10 w-full items-center justify-center border-l-2 transition-colors disabled:cursor-not-allowed ${
        active ? "border-fast bg-edge/50 text-fast" : "border-transparent text-slate-500 hover:bg-edge/25 hover:text-slate-300"
      }`;
    return (
      <nav aria-label="Bugs" className="flex h-full flex-col pt-2">
        {scenarios.map((s) => {
          const active = s.id === selectedId;
          return (
            <button
              key={s.id}
              type="button"
              title={`${s.filename} · ${s.subtitle}`}
              aria-label={s.filename}
              disabled={disabled && !active}
              onClick={() => onSelect(s.id)}
              className={railItem(active)}
            >
              <FileCodeMark className="size-4" />
              <span className={`absolute right-3 bottom-2 size-1.5 rounded-full ${DIFFICULTY_DOT[s.difficulty]}`} />
            </button>
          );
        })}
        <div className="mx-3 my-2 border-t border-edge" />
        <button
          type="button"
          title="custom.ts · paste your own code and tests"
          aria-label="custom.ts"
          disabled={disabled && selectedId !== CUSTOM_ID}
          onClick={() => onSelect(CUSTOM_ID)}
          className={railItem(selectedId === CUSTOM_ID)}
        >
          <FilePlusMark className="size-4" />
        </button>
      </nav>
    );
  }

  const item = (active: boolean) =>
    `group flex w-full items-start gap-2.5 border-l-2 px-4 py-2 text-left transition-colors disabled:cursor-not-allowed ${
      active ? "border-fast bg-edge/50" : "border-transparent hover:bg-edge/25"
    }`;

  return (
    <nav aria-label="Bugs" className="flex h-full flex-col">
      <SectionTitle>Bugs</SectionTitle>
      <ul>
        {scenarios.map((s) => {
          const active = s.id === selectedId;
          const b = baselines[s.id];
          return (
            <li key={s.id}>
              <button type="button" disabled={disabled && !active} onClick={() => onSelect(s.id)} className={item(active)}>
                <FileCodeMark className={`mt-0.5 size-4 shrink-0 ${active ? "text-fast" : "text-slate-500"}`} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className={`truncate font-mono text-[12.5px] ${active ? "text-slate-100" : "text-slate-300"}`}>{s.filename}</span>
                    {patched[s.id] && <span className="font-mono text-[10px] text-pass">M</span>}
                  </span>
                  <span className="mt-0.5 block truncate text-[11.5px] text-slate-500">{s.subtitle}</span>
                  <span className="mt-1 flex items-center gap-2 font-mono text-[10.5px] text-slate-500">
                    <span className={`size-1.5 rounded-full ${DIFFICULTY_DOT[s.difficulty]}`} />
                    {s.difficulty}
                    {b && (
                      <span className={b.passed === b.total ? "text-pass" : "text-fail"}>
                        · {b.passed}/{b.total} passing
                      </span>
                    )}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <SectionTitle>Your code</SectionTitle>
      <button type="button" disabled={disabled && selectedId !== CUSTOM_ID} onClick={() => onSelect(CUSTOM_ID)} className={item(selectedId === CUSTOM_ID)}>
        <FilePlusMark className={`mt-0.5 size-4 shrink-0 ${selectedId === CUSTOM_ID ? "text-fast" : "text-slate-500"}`} />
        <span className="min-w-0 flex-1">
          <span className={`block font-mono text-[12.5px] ${selectedId === CUSTOM_ID ? "text-slate-100" : "text-slate-300"}`}>custom.ts</span>
          <span className="mt-0.5 block text-[11.5px] text-slate-500">Paste a module and its node:test suite</span>
        </span>
      </button>
    </nav>
  );
}
