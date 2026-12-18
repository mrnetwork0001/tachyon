"use client";

import { Flag, Rocket, Square } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { CUSTOM_STARTER_CODE, CUSTOM_STARTER_TESTS } from "@/lib/customStarter";
import { shortModel } from "@/lib/format";
import { initialRaceState, isRunning, raceReducer } from "@/lib/raceState";
import { streamRace } from "@/lib/sseClient";
import type { AppConfigStatus, LaneId, RaceEvent, SandboxResult, Scenario } from "@/lib/types";
import { BaselineBar } from "./BaselineBar";
import { DiffModal, type DiffTarget } from "./DiffModal";
import { EscalationBanner } from "./EscalationBanner";
import { RaceTrack } from "./RaceTrack";
import { CUSTOM_ID, ScenarioPicker } from "./ScenarioPicker";
import { SetupBanner } from "./SetupBanner";
import { SourcePanel } from "./SourcePanel";
import { TelemetryBar } from "./TelemetryBar";

interface Props {
  scenarios: Scenario[];
  config: AppConfigStatus;
}

interface Preview {
  key: string;
  result: SandboxResult | null;
  error: string | null;
}

async function verify(code: string, testCode: string, signal?: AbortSignal): Promise<SandboxResult> {
  const res = await fetch("/api/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, testCode }),
    signal,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
  return json as SandboxResult;
}

export function Workbench({ scenarios, config }: Props) {
  const [selectedId, setSelectedId] = useState(scenarios[0]?.id ?? CUSTOM_ID);
  const [patchedCode, setPatchedCode] = useState<Record<string, string>>({});
  const [custom, setCustom] = useState({ code: CUSTOM_STARTER_CODE, testCode: CUSTOM_STARTER_TESTS, filename: "stats.ts" });
  const [customOriginal, setCustomOriginal] = useState<string | null>(null);
  const [forceEscalation, setForceEscalation] = useState(false);
  const [state, dispatch] = useReducer(raceReducer, initialRaceState);
  const [raceStartedAt, setRaceStartedAt] = useState<number | null>(null);
  const [diffTarget, setDiffTarget] = useState<DiffTarget | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const running = isRunning(state);
  const isCustom = selectedId === CUSTOM_ID;
  const scenario = scenarios.find((s) => s.id === selectedId);

  const current = useMemo(() => {
    if (isCustom || !scenario) {
      return {
        title: "Custom Code",
        description: "Paste any buggy TypeScript module + a node:test suite that imports from \"./solution\".",
        filename: custom.filename || "solution.ts",
        code: custom.code,
        testCode: custom.testCode,
        modified: customOriginal !== null,
      };
    }
    return {
      title: scenario.title,
      description: scenario.description,
      filename: scenario.filename,
      code: patchedCode[scenario.id] ?? scenario.code,
      testCode: scenario.testCode,
      modified: patchedCode[scenario.id] !== undefined,
    };
  }, [isCustom, scenario, custom, customOriginal, patchedCode]);

  const previewKey = `${current.code}\u0000${current.testCode}`;

  // Real baseline run whenever the code under test changes (debounced for typing in Custom).
  useEffect(() => {
    if (preview?.key === previewKey) return;
    const ctrl = new AbortController();
    const timer = setTimeout(
      async () => {
        setPreviewLoading(true);
        try {
          const result = await verify(current.code, current.testCode, ctrl.signal);
          setPreview({ key: previewKey, result, error: null });
        } catch (err) {
          if (!ctrl.signal.aborted) setPreview({ key: previewKey, result: null, error: err instanceof Error ? err.message : String(err) });
        } finally {
          if (!ctrl.signal.aborted) setPreviewLoading(false);
        }
      },
      isCustom ? 700 : 0,
    );
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on previewKey
  }, [previewKey]);

  const selectScenario = (id: string) => {
    if (running) return;
    setSelectedId(id);
    dispatch({ type: "reset" });
    setRaceStartedAt(null);
  };

  const launch = useCallback(async () => {
    if (running || !config.fireworksConfigured) return;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    dispatch({ type: "reset" });
    setRaceStartedAt(null);
    let finished = false;
    const onEvent = (event: RaceEvent) => {
      if (event.type === "race:start") setRaceStartedAt(performance.now());
      if (event.type === "race:complete" || (event.type === "race:error" && event.kind !== "runtime")) finished = true;
      dispatch({ type: "event", event });
    };
    try {
      await streamRace(
        {
          scenarioId: isCustom ? undefined : selectedId,
          code: current.code,
          testCode: current.testCode,
          filename: current.filename,
          forceEscalationDemo: forceEscalation,
        },
        onEvent,
        ctrl.signal,
      );
      if (!finished) dispatch({ type: "client-error", message: "The race stream ended before the race completed." });
    } catch (err) {
      dispatch({
        type: "client-error",
        message: ctrl.signal.aborted ? "Race stopped." : `Race stream failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      abortRef.current = null;
    }
  }, [running, config.fireworksConfigured, isCustom, selectedId, current, forceEscalation]);

  const stop = () => abortRef.current?.abort();

  // ⌘↵ / Ctrl+↵ launches.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        void launch();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [launch]);

  const openLaneDiff = useCallback(
    (laneId: LaneId) => {
      const lane = state.lanes[laneId];
      if (!lane?.diff || !lane.code) return;
      setDiffTarget({
        title: `Lane ${lane.index} · ${lane.name}${lane.isWinner ? " — winning patch" : ""}`,
        source: "lane",
        hypothesis: lane.hypothesis,
        code: lane.code,
        diff: lane.diff,
        passed: lane.status === "winner" || lane.status === "passed",
        filename: current.filename,
      });
    },
    [state.lanes, current.filename],
  );

  const openEscalationDiff = () => {
    const e = state.escalation;
    if (!e?.diff || !e.code) return;
    setDiffTarget({
      title: `Tier 2 · ${e.model.label}${e.isWinner ? " — winning patch" : ""}`,
      source: "escalation",
      hypothesis: e.hypothesis,
      code: e.code,
      diff: e.diff,
      passed: e.status === "passed",
      filename: current.filename,
    });
  };

  const reviewWinner = () => {
    if (state.winner === "escalation") openEscalationDiff();
    else if (state.winner) openLaneDiff(state.winner);
  };

  const applyAndVerify = async (code: string): Promise<SandboxResult> => {
    if (isCustom) {
      setCustomOriginal((orig) => orig ?? custom.code);
      setCustom((c) => ({ ...c, code }));
    } else if (scenario) {
      setPatchedCode((p) => ({ ...p, [scenario.id]: code }));
    }
    const result = await verify(code, current.testCode);
    setPreview({ key: `${code}\u0000${current.testCode}`, result, error: null });
    return result;
  };

  const resetSource = () => {
    if (isCustom) {
      if (customOriginal !== null) setCustom((c) => ({ ...c, code: customOriginal }));
      setCustomOriginal(null);
    } else if (scenario) {
      setPatchedCode((p) => {
        const next = { ...p };
        delete next[scenario.id];
        return next;
      });
    }
    dispatch({ type: "reset" });
  };

  const previewResult = preview?.key === previewKey ? preview.result : null;
  const previewError = preview?.key === previewKey ? preview.error : null;
  const winnerLabel =
    state.winner === "escalation"
      ? "Tier 2"
      : state.winner
        ? `L${state.lanes[state.winner]?.index} ${state.lanes[state.winner]?.name}`
        : null;

  const status = !config.fireworksConfigured
    ? { dot: "bg-closed", label: "Setup required" }
    : state.phase === "racing"
      ? { dot: "bg-fast animate-pulse", label: "Racing · 5 lanes" }
      : state.phase === "escalating"
        ? { dot: "bg-closed animate-pulse", label: "Tier 2 escalation" }
        : state.phase === "complete"
          ? state.winner
            ? { dot: "bg-pass", label: "Green patch verified" }
            : { dot: "bg-fail", label: "No passing patch" }
          : state.phase === "error"
            ? { dot: "bg-fail", label: "Error" }
            : { dot: "bg-pass", label: "Ready" };

  const launchDisabled = running || !config.fireworksConfigured;

  return (
    <div className="mx-auto flex max-w-[1680px] flex-col gap-3 px-4 pb-10">
      {/* ── Header ── */}
      <header className="sticky top-0 z-40 -mx-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-edge bg-ink/90 px-4 py-2.5 backdrop-blur">
        <div className="flex items-center gap-2.5">
          <Link href="/" title="Back to the Tachyon home page" className="flex items-center gap-2.5">
          <div className="flex size-7 items-center justify-center rounded-md border border-fast/50 bg-fast/10">
            <svg viewBox="0 0 24 24" className="size-4 text-fast" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
              <path d="M3 12h6M2 7h9M4 17h7" strokeLinecap="round" />
              <path d="M13 3l8 9-8 9" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div className="leading-none">
            <div className="font-mono text-sm font-bold tracking-[0.2em] text-slate-100">TACHYON</div>
            <div className="mt-0.5 text-[10px] text-slate-500">speculative patch racer</div>
          </div>
          </Link>
          <div className="ml-2 flex items-center gap-1.5 rounded-full border border-edge bg-panel px-2 py-0.5">
            <span className={`size-1.5 rounded-full ${status.dot}`} />
            <span className="font-mono text-[10.5px] text-slate-300">{status.label}</span>
          </div>
        </div>

        <ScenarioPicker scenarios={scenarios} selectedId={selectedId} disabled={running} onSelect={selectScenario} />

        <div className="ml-auto flex items-center gap-3">
          <label
            className="flex cursor-pointer items-center gap-2 text-[11px] text-slate-400 select-none"
            title="Run Tier 2 escalation after the fast lanes even if one passes. Lane results are never altered."
          >
            <span className="relative inline-flex">
              <input
                type="checkbox"
                className="peer sr-only"
                checked={forceEscalation}
                disabled={running}
                onChange={(e) => setForceEscalation(e.target.checked)}
              />
              <span className="h-4 w-7 rounded-full border border-edge bg-panel transition-colors peer-checked:border-closed/60 peer-checked:bg-closed/20" />
              <span className="absolute top-0.5 left-0.5 size-3 rounded-full bg-slate-500 transition-transform peer-checked:translate-x-3 peer-checked:bg-closed" />
            </span>
            <Flag className="size-3.5" /> Force Tier 2
          </label>
          {running ? (
            <button
              type="button"
              onClick={stop}
              className="inline-flex h-9 items-center gap-2 rounded-md border border-fail/60 px-4 text-sm font-semibold text-fail hover:bg-fail/10"
            >
              <Square className="size-3.5 fill-current" /> Stop
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void launch()}
              disabled={launchDisabled}
              title={config.fireworksConfigured ? "Launch race (⌘↵)" : "Set FIREWORKS_API_KEY to race"}
              className="inline-flex h-9 items-center gap-2 rounded-md bg-fast px-4 text-sm font-semibold text-ink shadow-[0_0_0_1px_rgb(34_211_238/0.4),0_0_20px_-6px_rgb(34_211_238/0.8)] hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
            >
              <Rocket className="size-4" />
              Launch Race
              <kbd className="rounded bg-ink/20 px-1 font-mono text-[10px]">⌘↵</kbd>
            </button>
          )}
        </div>
      </header>

      {!config.fireworksConfigured && <SetupBanner />}

      <TelemetryBar state={state} raceStartedAt={raceStartedAt} fastModel={config.fastModel} escalationInfo={config.escalation} />

      <BaselineBar
        result={previewResult}
        loading={previewLoading && !previewResult}
        error={previewError}
        patched={current.modified}
        winnerLabel={state.phase === "complete" ? winnerLabel : state.winner && state.winner !== "escalation" ? winnerLabel : null}
        onReviewWinner={reviewWinner}
      />

      {state.error && (
        <div role="alert" className="rounded-lg border border-fail/50 bg-fail/[0.07] px-4 py-2 text-xs text-fail">
          <span className="font-mono font-semibold tracking-wider uppercase">{state.error.kind} error · </span>
          {state.error.message}
        </div>
      )}

      <RaceTrack state={state} fastModel={config.fastModel} onOpenDiff={openLaneDiff} />

      {state.escalation && <EscalationBanner escalation={state.escalation} onOpenDiff={openEscalationDiff} />}

      <div className="flex items-center justify-between pt-2 font-mono text-[10.5px] text-slate-600">
        <span>
          Fast tier: {shortModel(config.fastModel)} × 5 · Tier 2: {config.escalation?.label ?? "not configured"}
        </span>
        <span>every PASS / FAIL badge = a real node:test run in an isolated sandbox</span>
      </div>

      <SourcePanel
        key={selectedId}
        editable={isCustom}
        title={current.title}
        description={current.description}
        filename={current.filename}
        code={current.code}
        testCode={current.testCode}
        modified={current.modified}
        disabled={running}
        onChange={(next) => setCustom((c) => ({ ...c, ...next }))}
        onReset={resetSource}
      />

      {diffTarget && <DiffModal target={diffTarget} onClose={() => setDiffTarget(null)} onApplyAndVerify={applyAndVerify} />}
    </div>
  );
}
