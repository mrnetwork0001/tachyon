"use client";

import { useEffect, useRef } from "react";

const LINE = "text-[12.5px] leading-[20px]";

/** Read-only source with a line-number gutter. Optionally follows the end while streaming. */
export function CodeView({ text, follow = false, cursor = false, dim = false }: { text: string; follow?: boolean; cursor?: boolean; dim?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const lines = text.length ? text.replace(/\n$/, "").split("\n") : [""];

  useEffect(() => {
    if (follow && ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [text, follow]);

  return (
    <div ref={ref} className="scroll-thin h-full overflow-auto">
      <div className={`grid min-w-max grid-cols-[auto_1fr] font-mono ${LINE}`}>
        {lines.map((line, i) => (
          <div key={i} className="contents">
            <span className="sticky left-0 bg-[#0b0c10] pr-4 pl-4 text-right text-slate-600 select-none">{i + 1}</span>
            <span className={`pr-6 whitespace-pre ${dim ? "text-slate-500 italic" : "text-slate-300"}`}>
              {line}
              {cursor && i === lines.length - 1 && <span className="animate-blink text-fast">▋</span>}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Editable source (Custom tab): textarea with a scroll-synced gutter. */
export function CodeEditor({
  value,
  disabled,
  label,
  onChange,
}: {
  value: string;
  disabled: boolean;
  label: string;
  onChange: (next: string) => void;
}) {
  const gutter = useRef<HTMLDivElement>(null);
  const count = value.split("\n").length;
  return (
    <div className="flex h-full overflow-hidden font-mono">
      <div ref={gutter} aria-hidden className={`overflow-hidden pt-0 pr-4 pl-4 text-right text-slate-600 select-none ${LINE}`}>
        {Array.from({ length: count }, (_, i) => (
          <div key={i}>{i + 1}</div>
        ))}
      </div>
      <textarea
        aria-label={label}
        value={value}
        disabled={disabled}
        spellCheck={false}
        wrap="off"
        onScroll={(e) => {
          if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop;
        }}
        onChange={(e) => onChange(e.target.value)}
        className={`scroll-thin h-full flex-1 resize-none bg-transparent pr-6 text-slate-200 outline-none disabled:opacity-70 ${LINE}`}
      />
    </div>
  );
}
