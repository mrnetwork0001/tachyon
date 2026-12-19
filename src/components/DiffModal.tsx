"use client";

import { parsePatch } from "diff";
import { FailMark, PassMark, SandboxMark, SaveMark, SpinnerMark } from "./icons";
import { useEffect, useMemo, useState } from "react";
import { fmtSeconds } from "@/lib/format";
import type { VerifyResponse } from "@/lib/types";

export interface DiffTarget {
  title: string;
  /** "lane" or "escalation" — used only for labelling. */
  source: string;
  hypothesis: string | null;
  code: string;
  diff: string;
  passed: boolean;
  filename: string;
}

interface Props {
  target: DiffTarget;
  onClose: () => void;
  /** Applies the patch to the workbench and re-runs the real test suite on it. */
  onApplyAndVerify: (code: string) => Promise<VerifyResponse>;
}

type Cell = { n: number; text: string; kind: "ctx" | "add" | "del" } | null;
interface Row {
  left: Cell;
  right: Cell;
}
type Section = { header: string; rows: Row[]; unified: { old: number | null; new: number | null; text: string; kind: "ctx" | "add" | "del" }[] };

function buildSections(diff: string): Section[] {
  const [file] = parsePatch(diff);
  if (!file) return [];
  return file.hunks.map((hunk) => {
    const rows: Row[] = [];
    const unified: Section["unified"] = [];
    let oldN = hunk.oldStart;
    let newN = hunk.newStart;
    let dels: Cell[] = [];
    let adds: Cell[] = [];
    const flush = () => {
      const n = Math.max(dels.length, adds.length);
      for (let i = 0; i < n; i++) rows.push({ left: dels[i] ?? null, right: adds[i] ?? null });
      dels = [];
      adds = [];
    };
    for (const line of hunk.lines) {
      const mark = line[0];
      const text = line.slice(1);
      if (mark === "\\") continue; // "\ No newline at end of file"
      if (mark === "-") {
        dels.push({ n: oldN, text, kind: "del" });
        unified.push({ old: oldN, new: null, text, kind: "del" });
        oldN++;
      } else if (mark === "+") {
        adds.push({ n: newN, text, kind: "add" });
        unified.push({ old: null, new: newN, text, kind: "add" });
        newN++;
      } else {
        flush();
        rows.push({ left: { n: oldN, text, kind: "ctx" }, right: { n: newN, text, kind: "ctx" } });
        unified.push({ old: oldN, new: newN, text, kind: "ctx" });
        oldN++;
        newN++;
      }
    }
    flush();
    return { header: `@@ -${hunk.oldStart},${hunk.oldLines} +${hunk.newStart},${hunk.newLines} @@`, rows, unified };
  });
}

const LINE_BG = { ctx: "", add: "bg-pass/10", del: "bg-fail/10" } as const;
const LINE_FG = { ctx: "text-slate-400", add: "text-emerald-200", del: "text-rose-200" } as const;
const MARK = { ctx: " ", add: "+", del: "-" } as const;

function SplitCell({ cell }: { cell: Cell }) {
  if (!cell) return <td colSpan={2} className="bg-panel-2/60" />;
  return (
    <>
      <td className={`w-10 border-r border-edge px-2 text-right align-top text-slate-600 select-none ${LINE_BG[cell.kind]}`}>{cell.n}</td>
      <td className={`px-2 whitespace-pre-wrap break-all ${LINE_BG[cell.kind]} ${LINE_FG[cell.kind]}`}>
        <span className="select-none text-slate-600">{MARK[cell.kind]} </span>
        {cell.text}
      </td>
    </>
  );
}

export function DiffModal({ target, onClose, onApplyAndVerify }: Props) {
  // Side-by-side needs width; phones start in unified view.
  const [mode, setMode] = useState<"split" | "unified">(() =>
    typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches ? "unified" : "split",
  );
  const [verifying, setVerifying] = useState(false);
  const [verify, setVerify] = useState<VerifyResponse | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const sections = useMemo(() => buildSections(target.diff), [target.diff]);
  const stats = useMemo(() => {
    let add = 0;
    let del = 0;
    for (const s of sections) {
      for (const l of s.unified) {
        if (l.kind === "add") add++;
        else if (l.kind === "del") del++;
      }
    }
    return { add, del };
  }, [sections]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const download = () => {
    const blob = new Blob([target.diff], { type: "text/x-patch" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${target.filename.replace(/\.[^.]+$/, "")}.tachyon.patch`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const applyAndVerify = async () => {
    setVerifying(true);
    setVerifyError(null);
    try {
      setVerify(await onApplyAndVerify(target.code));
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : String(err));
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Patch diff — ${target.title}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm max-md:p-0"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="flex max-h-[90vh] w-full max-w-6xl animate-pop flex-col overflow-hidden rounded-lg border border-edge-strong bg-panel shadow-2xl max-md:h-dvh max-md:max-h-none max-md:rounded-none max-md:border-0">
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-edge px-4 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-100">{target.title}</h2>
              <span
                className={`rounded border px-1.5 font-mono text-[10px] font-semibold ${
                  target.passed ? "border-pass/50 text-pass" : "border-fail/50 text-fail"
                }`}
              >
                {target.passed ? "VERIFIED PASS" : "FAILED IN SANDBOX"}
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                <span className="text-pass">+{stats.add}</span> <span className="text-fail">−{stats.del}</span> · {target.filename}
              </span>
            </div>
            {target.hypothesis && <p className="mt-1 text-xs text-slate-400">{target.hypothesis}</p>}
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded border border-edge p-0.5 text-[11px]">
              {(["split", "unified"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`rounded px-2 py-1 capitalize ${mode === m ? "bg-edge text-slate-100" : "text-slate-400 hover:text-slate-200"}`}
                >
                  {m}
                </button>
              ))}
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1 text-slate-400 hover:bg-edge hover:text-slate-100">
              <FailMark className="size-4" />
            </button>
          </div>
        </header>

        <div className="scroll-thin min-h-0 flex-1 overflow-auto bg-panel-2 font-mono text-[11.5px] leading-5">
          {sections.length === 0 && <p className="p-4 text-slate-500">No changes.</p>}
          {sections.map((section, i) => (
            <div key={i}>
              <div className="sticky top-0 z-10 border-y border-edge bg-panel px-3 py-1 text-[11px] text-fast/80">{section.header}</div>
              {mode === "split" ? (
                <table className="w-full table-fixed border-collapse">
                  <colgroup>
                    <col className="w-10" />
                    <col />
                    <col className="w-10" />
                    <col />
                  </colgroup>
                  <tbody>
                    {section.rows.map((row, j) => (
                      <tr key={j} className="border-b border-edge/40">
                        <SplitCell cell={row.left} />
                        <SplitCell cell={row.right} />
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <table className="w-full border-collapse">
                  <tbody>
                    {section.unified.map((l, j) => (
                      <tr key={j} className={LINE_BG[l.kind]}>
                        <td className="w-10 px-2 text-right text-slate-600 select-none">{l.old ?? ""}</td>
                        <td className="w-10 border-r border-edge px-2 text-right text-slate-600 select-none">{l.new ?? ""}</td>
                        <td className={`px-2 whitespace-pre-wrap break-all ${LINE_FG[l.kind]}`}>
                          <span className="select-none text-slate-600">{MARK[l.kind]} </span>
                          {l.text}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          ))}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-edge px-4 py-3">
          <div className="min-w-0 text-xs">
            {verifying && (
              <span className="inline-flex items-center gap-1.5 text-closed">
                <SpinnerMark className="size-3.5 animate-spin" /> Applying patch & running the test suite 3× in fresh sandboxes (flake check)…
              </span>
            )}
            {!verifying && verify && verify.stability && (
              <span className={`inline-flex flex-wrap items-center gap-x-1.5 ${verify.stability.passed === verify.stability.runs ? "text-pass" : "text-fail"}`}>
                {verify.stability.passed === verify.stability.runs ? <PassMark className="size-4" /> : <FailMark className="size-4" />}
                Applied. Flake check:{" "}
                <strong className="font-semibold">
                  {verify.stability.passed}/{verify.stability.runs} fresh sandbox runs green
                </strong>
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-400">
                  {verify.stability.results.map((r, i) => (
                    <span key={i} className={`inline-flex items-center gap-0.5 ${r.passed ? "text-pass" : "text-fail"}`}>
                      {r.passed ? <PassMark className="size-2.5" /> : <FailMark className="size-2.5" />}
                      {fmtSeconds(r.durationMs)}
                    </span>
                  ))}
                </span>
                {verify.stability.passed !== verify.stability.runs && <span>— flaky or failing patch</span>}
              </span>
            )}
            {!verifying && verify && !verify.stability && (
              <span className={`inline-flex items-center gap-1.5 ${verify.passed ? "text-pass" : "text-fail"}`}>
                {verify.passed ? <PassMark className="size-4" /> : <FailMark className="size-4" />}
                Applied. Re-verified in sandbox: {verify.passed ? "100% green" : "FAILED"} — {verify.testsPassed}/{verify.testsTotal} tests in{" "}
                {fmtSeconds(verify.durationMs)}
              </span>
            )}
            {!verifying && verifyError && <span className="text-fail">Re-verify failed: {verifyError}</span>}
            {!verifying && !verify && !verifyError && (
              <span className="text-slate-500">Apply writes the patch into the workbench, then runs the real tests 3× in fresh sandboxes to rule out a flaky pass.</span>
            )}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={download}
              className="inline-flex h-8 items-center gap-1.5 rounded border border-edge px-3 text-xs text-slate-200 hover:border-edge-strong"
            >
              <SaveMark className="size-3.5" /> Download .patch
            </button>
            <button
              type="button"
              onClick={applyAndVerify}
              disabled={verifying}
              className="inline-flex h-8 items-center gap-1.5 rounded bg-pass px-3 text-xs font-semibold text-ink hover:bg-emerald-400 disabled:opacity-60"
            >
              <SandboxMark className="size-3.5" /> Apply & Re-verify ×3
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
