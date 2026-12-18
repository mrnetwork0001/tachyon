"use client";

import { parsePatch } from "diff";
import { useMemo } from "react";

type Kind = "ctx" | "add" | "del";
interface Line {
  old: number | null;
  new: number | null;
  text: string;
  kind: Kind;
}

const BG: Record<Kind, string> = { ctx: "", add: "bg-pass/[0.09]", del: "bg-fail/[0.09]" };
const FG: Record<Kind, string> = { ctx: "text-slate-400", add: "text-emerald-200", del: "text-rose-200" };
const MARK: Record<Kind, string> = { ctx: " ", add: "+", del: "-" };

function parse(diff: string): { header: string; lines: Line[] }[] {
  const [file] = parsePatch(diff);
  if (!file) return [];
  return file.hunks.map((h) => {
    let o = h.oldStart;
    let n = h.newStart;
    const lines: Line[] = [];
    for (const raw of h.lines) {
      const c = raw[0];
      const text = raw.slice(1);
      if (c === "+") lines.push({ old: null, new: n++, text, kind: "add" });
      else if (c === "-") lines.push({ old: o++, new: null, text, kind: "del" });
      else if (c === " ") lines.push({ old: o++, new: n++, text, kind: "ctx" });
    }
    return { header: `@@ -${h.oldStart},${h.oldLines} +${h.newStart},${h.newLines} @@`, lines };
  });
}

export function diffStats(diff: string): { added: number; removed: number } {
  let added = 0;
  let removed = 0;
  for (const hunk of parse(diff))
    for (const l of hunk.lines) {
      if (l.kind === "add") added++;
      else if (l.kind === "del") removed++;
    }
  return { added, removed };
}

/** Inline unified diff with old/new line numbers, rendered like an editor's compare view. */
export function DiffView({ diff }: { diff: string }) {
  const hunks = useMemo(() => parse(diff), [diff]);
  if (hunks.length === 0) return <p className="p-4 font-mono text-xs text-slate-500">No changes.</p>;
  return (
    <div className="scroll-thin h-full overflow-auto font-mono text-[12.5px] leading-[20px]">
      {hunks.map((h, i) => (
        <div key={i}>
          <div className="sticky top-0 z-10 border-y border-edge bg-panel px-4 text-[11px] leading-6 text-slate-500">{h.header}</div>
          <table className="w-full min-w-max border-collapse">
            <tbody>
              {h.lines.map((l, j) => (
                <tr key={j} className={BG[l.kind]}>
                  <td className="w-10 pr-2 pl-4 text-right text-slate-600 select-none">{l.old ?? ""}</td>
                  <td className="w-10 pr-3 text-right text-slate-600 select-none">{l.new ?? ""}</td>
                  <td className={`pr-6 whitespace-pre ${FG[l.kind]}`}>
                    <span className="mr-2 text-slate-600 select-none">{MARK[l.kind]}</span>
                    {l.text}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
