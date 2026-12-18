"use client";

import { RotateCcw } from "lucide-react";
import { useState } from "react";

interface Props {
  editable: boolean;
  title: string;
  description: string;
  filename: string;
  code: string;
  testCode: string;
  modified: boolean;
  disabled: boolean;
  onChange?: (next: { code?: string; testCode?: string; filename?: string }) => void;
  onReset?: () => void;
}

export function SourcePanel({ editable, title, description, filename, code, testCode, modified, disabled, onChange, onReset }: Props) {
  const [tab, setTab] = useState<"code" | "test">("code");
  const value = tab === "code" ? code : testCode;
  const tabClass = (active: boolean) =>
    `h-8 border-b-2 px-3 font-mono text-xs ${active ? "border-fast text-slate-100" : "border-transparent text-slate-500 hover:text-slate-300"}`;

  return (
    <section aria-label="Source under test" className="overflow-hidden rounded-lg border border-edge bg-panel">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge px-3">
        <div className="flex items-center">
          <button type="button" className={tabClass(tab === "code")} onClick={() => setTab("code")}>
            {editable ? "solution.ts" : filename}
            {modified && <span className="ml-1.5 text-pass">● patched</span>}
          </button>
          <button type="button" className={tabClass(tab === "test")} onClick={() => setTab("test")}>
            solution.test.ts
          </button>
        </div>
        <div className="flex items-center gap-2 py-1.5">
          {editable && (
            <label className="flex items-center gap-1.5 font-mono text-[11px] text-slate-500">
              display name
              <input
                value={filename}
                disabled={disabled}
                maxLength={80}
                onChange={(e) => onChange?.({ filename: e.target.value })}
                className="h-6 w-36 rounded border border-edge bg-panel-2 px-1.5 text-slate-200 outline-none focus:border-fast/60"
              />
            </label>
          )}
          {modified && onReset && (
            <button
              type="button"
              disabled={disabled}
              onClick={onReset}
              className="inline-flex h-6 items-center gap-1 rounded border border-edge px-2 text-[11px] text-slate-300 hover:border-edge-strong disabled:opacity-40"
            >
              <RotateCcw className="size-3" /> Reset to original bug
            </button>
          )}
        </div>
      </div>
      <div className="px-3 pt-2 text-xs">
        <span className="font-semibold text-slate-200">{title}</span>
        <span className="text-slate-500"> — {description}</span>
      </div>
      {editable ? (
        <textarea
          aria-label={tab === "code" ? "Buggy source code" : "Test code"}
          value={value}
          disabled={disabled}
          spellCheck={false}
          onChange={(e) => onChange?.(tab === "code" ? { code: e.target.value } : { testCode: e.target.value })}
          className="scroll-thin m-3 block h-[420px] w-[calc(100%-1.5rem)] resize-y rounded border border-edge bg-panel-2 p-3 font-mono text-[12px] leading-relaxed text-slate-200 outline-none focus:border-fast/60"
        />
      ) : (
        <pre className="scroll-thin m-3 max-h-[420px] overflow-auto rounded border border-edge bg-panel-2 p-3 font-mono text-[12px] leading-relaxed text-slate-300">
          {value}
        </pre>
      )}
    </section>
  );
}
