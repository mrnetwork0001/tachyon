"use client";

import { DuelMark, FailMark, PassMark, SpinnerMark } from "./icons";
import { useEffect, useMemo, useRef, useState } from "react";
import { DiffView, diffStats } from "@/components/ide/DiffView";
import { fmtSeconds } from "@/lib/format";
import { laneModelLabel } from "@/lib/lanes";
import type { SandboxResult } from "@/lib/types";

export interface DuelCandidate {
  laneId: string; // "surgical" etc. or "escalation"
  label: string; // e.g. "L1 Surgical" or "Tier 2 escalation"
  model: string; // full model id (may be "" for escalation; then show "")
  hypothesis: string | null;
  code: string;
  diff: string;
  passed: boolean; // its result from the race (for context only)
}

interface Props {
  candidates: DuelCandidate[]; // lanes that produced a patch; at least 2 expected
  testCode: string;
  filename: string;
  onClose: () => void;
}

type Side = "left" | "right";

async function verifyPatch(code: string, testCode: string): Promise<SandboxResult> {
  const res = await fetch("/api/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, testCode }),
  });
  const json = (await res.json()) as (SandboxResult & { error?: string }) | { error?: string };
  if (!res.ok) throw new Error(("error" in json && json.error) || "HTTP " + res.status);
  return json as SandboxResult;
}

export function DuelModal({ candidates, testCode, filename, onClose }: Props) {
  const enough = candidates.length >= 2;
  const [leftId, setLeftId] = useState(() => candidates[0]?.laneId ?? "");
  const [rightId, setRightId] = useState(() => candidates[1]?.laneId ?? "");
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<{ left: SandboxResult | null; right: SandboxResult | null }>({
    left: null,
    right: null,
  });
  const [errors, setErrors] = useState<{ left: string | null; right: string | null }>({ left: null, right: null });
  const runIdRef = useRef(0);

  const left = useMemo(() => candidates.find((c) => c.laneId === leftId) ?? null, [candidates, leftId]);
  const right = useMemo(() => candidates.find((c) => c.laneId === rightId) ?? null, [candidates, rightId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Invalidate any in-flight duel when the modal goes away.
  useEffect(() => {
    const ref = runIdRef;
    return () => {
      ref.current++;
    };
  }, []);

  const pick = (side: Side, laneId: string) => {
    runIdRef.current++;
    setRunning(false);
    if (side === "left") {
      setLeftId(laneId);
      setResults((r) => ({ ...r, left: null }));
      setErrors((e) => ({ ...e, left: null }));
    } else {
      setRightId(laneId);
      setResults((r) => ({ ...r, right: null }));
      setErrors((e) => ({ ...e, right: null }));
    }
  };

  const runDuel = async () => {
    if (!left || !right || left.laneId === right.laneId) return;
    const runId = ++runIdRef.current;
    setRunning(true);
    setResults({ left: null, right: null });
    setErrors({ left: null, right: null });

    const runSide = async (side: Side, candidate: DuelCandidate) => {
      try {
        const result = await verifyPatch(candidate.code, testCode);
        if (runIdRef.current !== runId) return;
        setResults((r) => ({ ...r, [side]: result }));
      } catch (err) {
        if (runIdRef.current !== runId) return;
        const message = err instanceof Error ? err.message : String(err);
        setErrors((e) => ({ ...e, [side]: message }));
      }
    };

    await Promise.all([runSide("left", left), runSide("right", right)]);
    if (runIdRef.current === runId) setRunning(false);
  };

  const verdict = useMemo(() => {
    if (running || !left || !right) return null;
    const l = results.left;
    const r = results.right;
    if (!l || !r) return null;
    if (l.passed && r.passed) return "Both patches pass the real test suite.";
    if (!l.passed && !r.passed) return "Neither patch passed.";
    if (l.passed) return `Winner of the duel: ${left.label} — passed the real tests while ${right.label} failed.`;
    return `Winner of the duel: ${right.label} — passed the real tests while ${left.label} failed.`;
  }, [running, left, right, results]);

  const renderSide = (side: Side, candidate: DuelCandidate | null) => {
    const result = results[side];
    const error = errors[side];
    const stats = candidate ? diffStats(candidate.diff) : { added: 0, removed: 0 };
    return (
      <section key={side} className="flex min-w-0 flex-col rounded border border-edge bg-panel-2">
        <div className="flex flex-col gap-1.5 border-b border-edge px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-xs font-semibold text-slate-100">{candidate ? candidate.label : "—"}</h3>
            {candidate?.model && (
              <span className="rounded border border-edge px-1.5 font-mono text-[10px] text-slate-400">
                {laneModelLabel(candidate.model)}
              </span>
            )}
            {candidate && (
              <span className="font-mono text-[11px] text-slate-500">
                <span className="text-pass">+{stats.added}</span> <span className="text-fail">−{stats.removed}</span>
              </span>
            )}
          </div>
          {candidate?.hypothesis && <p className="line-clamp-2 text-xs text-slate-400">{candidate.hypothesis}</p>}
          <div className="min-h-5 text-[11px]">
            {running && !result && !error && (
              <span className="inline-flex items-center gap-1.5 text-fast">
                <SpinnerMark className="size-3.5 animate-spin" /> running in sandbox…
              </span>
            )}
            {!running && error && <span className="text-fail">Sandbox error: {error}</span>}
            {result && (
              <span
                className={`inline-flex items-center gap-1.5 rounded border px-1.5 py-0.5 font-mono font-semibold ${
                  result.passed ? "border-pass/50 text-pass" : "border-fail/50 text-fail"
                }`}
              >
                {result.passed ? <PassMark className="size-3.5" /> : <FailMark className="size-3.5" />}
                {result.passed ? "PASSED" : "FAILED"} {result.testsPassed}/{result.testsTotal} in {fmtSeconds(result.durationMs)}
              </span>
            )}
            {!running && !result && !error && <span className="text-slate-500">Not run yet.</span>}
          </div>
        </div>
        <div className="max-h-[45vh] min-h-0 flex-1 overflow-auto">
          {candidate ? <DiffView diff={candidate.diff} /> : <p className="p-4 text-xs text-slate-500">Pick a patch.</p>}
        </div>
      </section>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Two-patch duel — ${filename}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm max-md:p-0"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="flex max-h-[90vh] w-full max-w-6xl animate-pop flex-col overflow-hidden rounded-lg border border-edge-strong bg-panel shadow-2xl max-md:h-dvh max-md:max-h-none max-md:rounded-none max-md:border-0">
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-edge px-4 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <DuelMark className="size-4 text-fast" />
              <h2 className="text-sm font-semibold text-slate-100">Two-patch duel</h2>
              <span className="font-mono text-[11px] text-slate-500">{filename}</span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Pit any two candidate patches against each other in fresh sandboxes running the same test suite.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1 text-slate-400 hover:bg-edge hover:text-slate-100">
            <FailMark className="size-4" />
          </button>
        </header>

        {!enough ? (
          <div className="flex min-h-0 flex-1 items-center justify-center p-6">
            <p className="text-sm text-slate-400">Need at least two patches to duel.</p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-end gap-3 border-b border-edge px-4 py-3">
              <label className="flex min-w-0 flex-1 flex-col gap-1 text-[11px] text-slate-400">
                Left patch
                <select
                  value={leftId}
                  onChange={(e) => pick("left", e.target.value)}
                  disabled={running}
                  className="h-8 w-full min-w-0 rounded border border-edge bg-ink px-2 text-xs text-slate-200 disabled:opacity-60"
                >
                  {candidates.map((c) => (
                    <option key={c.laneId} value={c.laneId} disabled={c.laneId === rightId}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex min-w-0 flex-1 flex-col gap-1 text-[11px] text-slate-400">
                Right patch
                <select
                  value={rightId}
                  onChange={(e) => pick("right", e.target.value)}
                  disabled={running}
                  className="h-8 w-full min-w-0 rounded border border-edge bg-ink px-2 text-xs text-slate-200 disabled:opacity-60"
                >
                  {candidates.map((c) => (
                    <option key={c.laneId} value={c.laneId} disabled={c.laneId === leftId}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={runDuel}
                disabled={running || !left || !right || left.laneId === right.laneId}
                className="inline-flex h-8 items-center gap-1.5 rounded bg-fast px-3 text-xs font-semibold text-ink hover:bg-cyan-300 disabled:opacity-60"
              >
                {running ? <SpinnerMark className="size-3.5 animate-spin" /> : <DuelMark className="size-3.5" />}
                {running ? "Running duel…" : "Run duel in sandbox"}
              </button>
            </div>

            <div className="scroll-thin min-h-0 flex-1 overflow-auto p-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {renderSide("left", left)}
                {renderSide("right", right)}
              </div>
            </div>
          </>
        )}

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-edge px-4 py-3">
          <div className="min-w-0 text-xs">
            {verdict ? (
              <span className="font-medium text-slate-100">{verdict}</span>
            ) : (
              <span className="text-slate-500">Both patches run in fresh sandboxes against the same test suite. Results are real.</span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 items-center gap-1.5 rounded border border-edge px-3 text-xs text-slate-200 hover:border-edge-strong"
          >
            Close
          </button>
        </footer>
      </div>
    </div>
  );
}
