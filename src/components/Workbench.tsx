"use client";

import { BoostMark, BugMark, PassMark, DuelMark, FailMark, FileCodeMark, OutputMark, PlayMark, ResetMark, SandboxMark, SaveMark, SidebarMark, StopMark, TachyonMark, WinnerFlag } from "./icons";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { CUSTOM_STARTER_CODE, CUSTOM_STARTER_TESTS } from "@/lib/customStarter";
import { fmtSeconds, shortModel } from "@/lib/format";
import { addHistoryEntry, clearHistory, entryFromState, loadHistory, type HistoryEntry } from "@/lib/history";
import { laneMetas } from "@/lib/lanes";
import { buildReplayUrl, type TimedEvent } from "@/lib/replay";
import { buildRaceReport, reportFilename } from "@/lib/report";
import { initialRaceState, isRunning, raceReducer } from "@/lib/raceState";
import { streamRace } from "@/lib/sseClient";
import type { AppConfigStatus, LaneId, RaceEvent, Scenario, VerifyResponse } from "@/lib/types";
import { DiffModal, type DiffTarget } from "./DiffModal";
import { DuelModal, type DuelCandidate } from "./DuelModal";
import { GuideModal } from "./GuideModal";
import { CodeEditor, CodeView } from "./ide/CodeView";
import { DiffView, diffStats } from "./ide/DiffView";
import { CUSTOM_ID, Explorer } from "./ide/Explorer";
import { RacePanel, type Focus } from "./ide/RacePanel";

interface Props {
  scenarios: Scenario[];
  config: AppConfigStatus;
}

type MobileTab = "bugs" | "code" | "race" | "output";

/** True below the md breakpoint (phones), where the workspace shows one pane at a time. */
function useIsMobile(): boolean {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return mobile;
}

interface Preview {
  key: string;
  result: VerifyResponse | null;
  error: string | null;
}

async function verify(code: string, testCode: string, signal?: AbortSignal, runs = 1): Promise<VerifyResponse> {
  const res = await fetch("/api/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(runs > 1 ? { code, testCode, runs } : { code, testCode }),
    signal,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
  return json as VerifyResponse;
}

export function Workbench({ scenarios, config }: Props) {
  const [selectedId, setSelectedId] = useState(scenarios[0]?.id ?? CUSTOM_ID);
  const [patchedCode, setPatchedCode] = useState<Record<string, string>>({});
  const [custom, setCustom] = useState({ code: CUSTOM_STARTER_CODE, testCode: CUSTOM_STARTER_TESTS, filename: "stats.ts" });
  const [customOriginal, setCustomOriginal] = useState<string | null>(null);
  const [forceEscalation, setForceEscalation] = useState(false);
  const [stopOnFirstGreen, setStopOnFirstGreen] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [duelOpen, setDuelOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const eventsRef = useRef<TimedEvent[]>([]);
  const raceStartRef = useRef(0);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [state, dispatch] = useReducer(raceReducer, initialRaceState);
  const [raceStartedAt, setRaceStartedAt] = useState<number | null>(null);
  const [diffTarget, setDiffTarget] = useState<DiffTarget | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const [focus, setFocusState] = useState<Focus>({ kind: "source" });
  const [explorerOpen, setExplorerOpen] = useState(true);
  const [mobileTab, setMobileTab] = useState<MobileTab>("code");
  const isMobile = useIsMobile();

  // Restore the sidebar preference after hydration (localStorage is client-only).
  useEffect(() => {
    const saved = localStorage.getItem("tachyon.explorer");
    // No saved choice yet: start collapsed on narrower laptops so the code pane has room.
    if (saved === "closed" || (saved === null && window.innerWidth < 1360)) setExplorerOpen(false);
    setHistory(loadHistory());
    // First visit: open the short guide once so a new user knows what the lanes and buttons do.
    if (!localStorage.getItem("tachyon.guide")) setGuideOpen(true);
  }, []);

  const closeGuide = useCallback(() => {
    setGuideOpen(false);
    try {
      localStorage.setItem("tachyon.guide", "seen");
    } catch {
      /* storage unavailable: the guide simply shows again next time */
    }
  }, []);

  const flashNotice = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 4000);
  }, []);

  const toggleExplorer = useCallback(() => {
    setExplorerOpen((open) => {
      localStorage.setItem("tachyon.explorer", open ? "closed" : "open");
      return !open;
    });
  }, []);

  // ⌘B / Ctrl+B toggles the sidebar, as in most editors.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggleExplorer();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleExplorer]);
  /** Set once the user picks something in the race panel; stops auto-follow until the next launch. */
  const userPicked = useRef(false);
  const [baselines, setBaselines] = useState<Record<string, { passed: number; total: number } | undefined>>({});
  const metas = useMemo(() => laneMetas(config.laneModels ?? config.fastModel), [config.laneModels, config.fastModel]);
  const laneModelCount = useMemo(() => new Set(metas.map((m) => m.model)).size, [metas]);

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
    setFocusState({ kind: "source" });
    setMobileTab("code");
  };

  const launch = useCallback(async () => {
    if (running || !config.fireworksConfigured) return;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    dispatch({ type: "reset" });
    setRaceStartedAt(null);
    userPicked.current = false;
    eventsRef.current = [];
    raceStartRef.current = performance.now();
    let finished = false;
    const onEvent = (event: RaceEvent) => {
      const now = performance.now();
      if (event.type === "race:start") {
        raceStartRef.current = now;
        setRaceStartedAt(now);
        // Follow lane 1's live stream in the editor until a winner appears.
        setFocusState({ kind: "lane", id: event.lanes[0]?.id ?? "surgical" });
        // Phones watch the race itself.
        setMobileTab("race");
      }
      eventsRef.current.push({ t: Math.round(now - raceStartRef.current), e: event });
      if (event.type === "race:complete") {
        // Fold the captured events to get the final state, then record this race in the history.
        const finalState = eventsRef.current.reduce(
          (acc, te) => raceReducer(acc, { type: "event", event: te.e }),
          initialRaceState,
        );
        const entry = entryFromState(finalState, current.title, current.filename);
        if (entry) setHistory(addHistoryEntry(entry));
      }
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
          stopOnFirstGreen,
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
  }, [running, config.fireworksConfigured, isCustom, selectedId, current, forceEscalation, stopOnFirstGreen]);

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

  const applyAndVerify = async (code: string): Promise<VerifyResponse> => {
    if (isCustom) {
      setCustomOriginal((orig) => orig ?? custom.code);
      setCustom((c) => ({ ...c, code }));
    } else if (scenario) {
      setPatchedCode((p) => ({ ...p, [scenario.id]: code }));
    }
    // Flake check: the patched file must pass 3 fresh sandbox runs, not just one lucky run.
    const result = await verify(code, current.testCode, undefined, 3);
    setPreview({ key: `${code}\u0000${current.testCode}`, result, error: null });
    if (result.passed) {
      // Let the green confirmation register, then close and show the patched file.
      setTimeout(() => {
        setDiffTarget(null);
        userPicked.current = true;
        setFocusState({ kind: "source" });
      }, 1200);
    }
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
    setFocusState({ kind: "source" });
  };

  const setFocus = (next: Focus) => {
    userPicked.current = true;
    setFocusState(next);
    if (next.kind === "lane" || next.kind === "t2") setMobileTab("code");
  };

  // Jump to the winning patch as soon as one is verified (unless the user is browsing).
  useEffect(() => {
    if (state.winner && !userPicked.current) {
      setFocusState(state.winner === "escalation" ? { kind: "t2" } : { kind: "lane", id: state.winner });
      // On phones, let the winner flag show on the race tab for a moment, then open the diff.
      const t = setTimeout(() => {
        if (!userPicked.current) setMobileTab("code");
      }, 1400);
      return () => clearTimeout(t);
    }
  }, [state.winner]);

  // Escalation started and nobody won: show Tier 2 working.
  useEffect(() => {
    if (state.escalation && !state.winner && !userPicked.current) setFocusState({ kind: "t2" });
  }, [state.escalation, state.winner]);

  const previewResult = preview?.key === previewKey ? preview.result : null;
  const previewError = preview?.key === previewKey ? preview.error : null;

  // Remember the latest baseline per bug for the explorer.
  useEffect(() => {
    if (previewResult)
      setBaselines((b) => ({ ...b, [selectedId]: { passed: previewResult.testsPassed, total: previewResult.testsTotal } }));
  }, [previewResult, selectedId]);

  const status = !config.fireworksConfigured
    ? { dot: "bg-closed", label: "Setup required" }
    : state.phase === "racing"
      ? { dot: "bg-fast animate-pulse", label: "Racing 5 lanes" }
      : state.phase === "escalating"
        ? { dot: "bg-closed animate-pulse", label: "Tier 2 escalation" }
        : state.phase === "complete"
          ? state.winner
            ? { dot: "bg-pass", label: `Green patch verified in ${fmtSeconds(state.ttgpMs)}` }
            : { dot: "bg-fail", label: "No passing patch" }
          : state.phase === "error"
            ? { dot: "bg-fail", label: "Error" }
            : { dot: "bg-slate-500", label: "Ready" };

  const launchDisabled = running || !config.fireworksConfigured;

  // ── What the editor shows ──
  const focusedLane = focus.kind === "lane" ? state.lanes[focus.id] : undefined;
  const focusedT2 = focus.kind === "t2" ? state.escalation : null;
  const candidate = focusedLane
    ? {
        label: `L${focusedLane.index} ${focusedLane.name}`,
        tone: "fast" as const,
        streaming: focusedLane.status === "streaming",
        code: focusedLane.code,
        stream: focusedLane.code ?? focusedLane.output,
        reasoning: focusedLane.reasoning,
        diff: focusedLane.diff,
        hypothesis: focusedLane.hypothesis,
        error: focusedLane.error,
        passed: focusedLane.status === "winner" || focusedLane.status === "passed",
        failed: focusedLane.status === "failed" || focusedLane.status === "error",
        isWinner: focusedLane.isWinner,
        log: [focusedLane.error, focusedLane.stdout, focusedLane.stderr].filter(Boolean).join("\n\n").trim(),
        tests: focusedLane.testsTotal ? `${focusedLane.testsPassed}/${focusedLane.testsTotal}` : null,
      }
    : focusedT2
      ? {
          label: "Tier 2 escalation",
          tone: "closed" as const,
          streaming: focusedT2.status === "streaming",
          code: focusedT2.code,
          stream: focusedT2.code ?? focusedT2.output,
          reasoning: focusedT2.reasoning,
          diff: focusedT2.diff,
          hypothesis: focusedT2.hypothesis,
          error: focusedT2.error,
          passed: focusedT2.status === "passed",
          failed: focusedT2.status === "failed",
          isWinner: focusedT2.isWinner,
          log: [focusedT2.error, focusedT2.stdout, focusedT2.stderr].filter(Boolean).join("\n\n").trim(),
          tests: focusedT2.testsTotal ? `${focusedT2.testsPassed}/${focusedT2.testsTotal}` : null,
        }
      : null;

  const openReview = () => {
    if (focus.kind === "lane") openLaneDiff(focus.id);
    else if (focus.kind === "t2") openEscalationDiff();
  };

  const downloadPatch = () => {
    if (!candidate?.diff) return;
    const blob = new Blob([candidate.diff], { type: "text/x-diff" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${current.filename.replace(/\.[^.]+$/, "")}.${candidate.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.patch`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportReport = () => {
    const originalCode = isCustom ? (customOriginal ?? custom.code) : (scenario?.code ?? current.code);
    const md = buildRaceReport({
      title: current.title,
      filename: current.filename,
      originalCode,
      testCode: current.testCode,
      state,
      config,
    });
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = reportFilename(current.title);
    a.click();
    URL.revokeObjectURL(url);
  };

  const shareReplay = async () => {
    try {
      const url = await buildReplayUrl(eventsRef.current);
      await navigator.clipboard.writeText(url);
      flashNotice("Replay link copied to clipboard");
    } catch {
      flashNotice("Could not copy the replay link");
    }
  };

  const clearRaceHistory = () => {
    clearHistory();
    setHistory([]);
  };

  // Every lane (and Tier 2) that produced a patch can be pitted against any other.
  const duelCandidates: DuelCandidate[] = [];
  for (const id of state.laneOrder) {
    const lane = state.lanes[id];
    if (lane?.code && lane.diff)
      duelCandidates.push({
        laneId: lane.id,
        label: `L${lane.index} ${lane.name}`,
        model: lane.model,
        hypothesis: lane.hypothesis,
        code: lane.code,
        diff: lane.diff,
        passed: lane.status === "winner" || lane.status === "passed",
      });
  }
  if (state.escalation?.code && state.escalation.diff) {
    duelCandidates.push({
      laneId: "escalation",
      label: "Tier 2 escalation",
      model: state.escalation.model.provider === "fireworks-fallback" ? state.escalation.model.model : "",
      hypothesis: state.escalation.hypothesis,
      code: state.escalation.code,
      diff: state.escalation.diff,
      passed: state.escalation.status === "passed",
    });
  }

  const testFile = isCustom ? "custom.test.ts" : current.filename.replace(/\.ts$/, ".test.ts");
  const tab = (active: boolean) =>
    `flex h-full shrink-0 items-center gap-2 border-r border-edge px-4 font-mono text-[12px] transition-colors ${
      active ? "bg-ink text-slate-100 shadow-[inset_0_1px_0_0_var(--color-fast)]" : "text-slate-500 hover:text-slate-300"
    }`;

  // ── Output panel ──
  let outputTitle = "baseline run";
  let outputBody = "";
  let outputMeta: React.ReactNode = null;
  if (candidate) {
    outputTitle = `${candidate.label} · test run`;
    outputBody = candidate.log || (candidate.streaming ? "Waiting for the patch: tests run as soon as the model finishes writing." : "No test output.");
    if (candidate.tests) outputMeta = <span className={candidate.passed ? "text-pass" : "text-fail"}>{candidate.tests} tests passed</span>;
  } else if (previewResult) {
    if (current.modified) outputTitle = "patched file · re-verified";
    outputBody = [previewResult.stdout, previewResult.stderr].filter(Boolean).join("\n").trim();
    outputMeta = (
      <span className={previewResult.passed ? "text-pass" : "text-fail"}>
        {previewResult.testsPassed}/{previewResult.testsTotal} passing · {fmtSeconds(previewResult.durationMs)}
      </span>
    );
  } else if (previewError) {
    outputBody = previewError;
  } else {
    outputBody = previewLoading ? "Running the test suite in a fresh sandbox…" : "";
  }

  return (
    <div
      data-phase={state.phase}
      data-won={state.winner ? "true" : "false"}
      className="relative isolate flex h-dvh flex-col overflow-hidden bg-ink text-slate-200"
    >
      {/* Ambient stage behind the workspace: glows, dotted grid, speed lines, a faint chevron. */}
      <div aria-hidden className="app-stage">
        <TachyonMark
          strokeWidth={0.7}
          className="absolute -right-24 -bottom-32 size-[560px] text-slate-200 opacity-[0.04]"
        />
        <TachyonMark strokeWidth={0.5} className="absolute -top-24 -left-20 size-[360px] text-slate-200 opacity-[0.03]" />
      </div>
      <div aria-hidden className="app-aura" />

      {/* ── Title bar ── */}
      <header className="flex h-11 shrink-0 items-center gap-4 border-b border-edge bg-panel/70 px-3 backdrop-blur-md">
        <button
          type="button"
          onClick={toggleExplorer}
          aria-label={explorerOpen ? "Collapse sidebar" : "Expand sidebar"}
          aria-expanded={explorerOpen}
          title={`${explorerOpen ? "Collapse" : "Expand"} sidebar (⌘B)`}
          className="flex size-7 items-center justify-center rounded text-slate-500 hover:bg-edge/60 hover:text-slate-200 max-md:hidden"
        >
          <SidebarMark open={explorerOpen} className="size-4" />
        </button>
        <Link href="/" title="Tachyon home" className="flex items-center gap-2 pr-2">
          <span className="flex size-6 items-center justify-center rounded border border-fast/40 bg-fast/10">
            <TachyonMark className="size-3.5 text-fast" />
          </span>
          <span className="font-mono text-[12px] font-bold tracking-[0.2em] text-slate-100">TACHYON</span>
        </Link>
        <div className="hidden min-w-0 items-center gap-1.5 font-mono text-[12px] text-slate-500 md:flex">
          <span>bugs</span>
          <span className="text-slate-700">/</span>
          <span className="truncate text-slate-300">{isCustom ? "custom.ts" : current.filename}</span>
          <span className="ml-3 truncate font-sans text-[12px] text-slate-500">{current.title}</span>
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-2 md:gap-3">
          {notice && <span className="font-mono text-[10.5px] text-fast max-md:hidden">{notice}</span>}
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            title="How Tachyon works: the steps and what each lane is for"
            className="inline-flex h-8 shrink-0 items-center rounded border border-edge px-2.5 font-mono text-[11px] tracking-[0.08em] text-slate-300 uppercase hover:border-edge-strong hover:text-slate-100 md:h-7"
          >
            <span className="max-sm:hidden">Guide</span>
            <span className="sm:hidden">?</span>
          </button>
          <label
            className="flex cursor-pointer items-center gap-2 text-[12px] text-slate-400 select-none max-md:hidden"
            title="Cancel the lanes that are still writing as soon as one patch passes the real tests."
          >
            <input
              type="checkbox"
              className="size-3.5 accent-[var(--color-fast)]"
              checked={stopOnFirstGreen}
              disabled={running}
              onChange={(e) => setStopOnFirstGreen(e.target.checked)}
            />
            <WinnerFlag className="size-3.5 text-fast/80" /> <span className="max-lg:hidden">Stop on first green</span>
            <span className="lg:hidden">Stop on green</span>
          </label>
          <label
            className="flex cursor-pointer items-center gap-2 text-[12px] text-slate-400 select-none max-md:hidden"
            title="Run Tier 2 escalation after the fast lanes even if one passes. Lane results are never altered."
          >
            <input
              type="checkbox"
              className="size-3.5 accent-[var(--color-closed)]"
              checked={forceEscalation}
              disabled={running}
              onChange={(e) => setForceEscalation(e.target.checked)}
            />
            <BoostMark className="size-3.5 text-closed/80" /> <span className="max-sm:hidden">Also run Tier 2</span>
            <span className="sm:hidden">Tier 2</span>
          </label>
          {running ? (
            <button
              type="button"
              onClick={stop}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded border border-fail/60 px-3 text-[12px] font-medium whitespace-nowrap text-fail hover:bg-fail/10 md:h-7"
            >
              <StopMark className="size-3" /> Stop
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void launch()}
              disabled={launchDisabled}
              title={config.fireworksConfigured ? "Run the race (⌘↵)" : "Set FIREWORKS_API_KEY to race"}
              className="inline-flex h-8 shrink-0 items-center gap-2 rounded bg-fast px-3 text-[12px] font-semibold whitespace-nowrap text-ink hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-40 md:h-7"
            >
              <PlayMark className="size-3" /> Run race
              <span className="font-mono text-[10.5px] font-normal text-ink/60 max-md:hidden">⌘↵</span>
            </button>
          )}
        </div>
      </header>

      {!config.fireworksConfigured && (
        <div role="alert" className="shrink-0 border-b border-closed/40 bg-closed/[0.07] px-4 py-2 text-[12px] text-closed">
          FIREWORKS_API_KEY is not set. Add it to <code className="font-mono">.env.local</code> and restart the server; baseline test runs still work.
        </div>
      )}

      {/* ── Body ── */}
      <div
        className={`grid min-h-0 flex-1 grid-cols-1 transition-[grid-template-columns] duration-200 ease-out ${
          explorerOpen ? "md:grid-cols-[232px_minmax(0,1fr)_320px]" : "md:grid-cols-[48px_minmax(0,1fr)_320px]"
        }`}
      >
        <div className={`scroll-thin min-h-0 overflow-y-auto border-edge bg-panel/55 backdrop-blur-sm md:border-r ${mobileTab === "bugs" ? "" : "max-md:hidden"}`}>
          <Explorer
            collapsed={!explorerOpen && !isMobile}
            scenarios={scenarios}
            selectedId={selectedId}
            disabled={running}
            baselines={baselines}
            patched={Object.fromEntries(Object.keys(patchedCode).map((k) => [k, true]))}
            onSelect={selectScenario}
          />
        </div>

        {/* Editor + output */}
        <div
          className={`flex min-h-0 min-w-0 flex-col md:grid md:grid-rows-[minmax(0,1fr)_200px] ${
            mobileTab === "code" || mobileTab === "output" ? "" : "max-md:hidden"
          }`}
        >
          <section aria-label="Editor" className={`flex min-h-0 min-w-0 flex-col max-md:flex-1 ${mobileTab === "code" ? "" : "max-md:hidden"}`}>
            <div className="scroll-thin flex h-9 shrink-0 items-stretch overflow-x-auto border-b border-edge bg-panel/60">
              <button type="button" className={tab(focus.kind === "source")} onClick={() => setFocus({ kind: "source" })}>
                {isCustom ? "custom.ts" : current.filename}
                {current.modified && <span className="text-[10px] text-pass">M</span>}
              </button>
              <button type="button" className={tab(focus.kind === "tests")} onClick={() => setFocus({ kind: "tests" })}>
                {testFile}
              </button>
              {candidate && (
                <div className={tab(true)}>
                  <span className={candidate.tone === "closed" ? "text-closed" : "text-fast"}>{candidate.label}</span>
                  <span className="text-slate-500">{candidate.diff ? "diff" : candidate.streaming ? "live" : ""}</span>
                  <button type="button" aria-label="Close" onClick={() => setFocus({ kind: "source" })} className="text-slate-500 hover:text-slate-200">
                    <FailMark className="size-3.5" />
                  </button>
                </div>
              )}
              <div className="ml-auto flex items-center gap-2 px-3">
                {isCustom && !candidate && (
                  <label className="flex items-center gap-1.5 font-mono text-[11px] text-slate-500">
                    name
                    <input
                      value={custom.filename}
                      disabled={running}
                      maxLength={80}
                      onChange={(e) => setCustom((c) => ({ ...c, filename: e.target.value }))}
                      className="h-6 w-28 rounded border border-edge bg-ink px-1.5 text-slate-200 outline-none focus:border-fast/60"
                    />
                  </label>
                )}
                {current.modified && !candidate && (
                  <button
                    type="button"
                    disabled={running}
                    onClick={resetSource}
                    className="inline-flex h-6 items-center gap-1 rounded px-2 text-[11px] text-slate-400 hover:bg-edge/60 hover:text-slate-200 disabled:opacity-40"
                  >
                    <ResetMark className="size-3" /> Restore bug
                  </button>
                )}
              </div>
            </div>

            {/* Candidate header: what this patch claims and what to do with it */}
            {candidate && (
              <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-edge px-4 py-2.5">
                {candidate.isWinner && candidate.hypothesis ? (
                  <div className="flex min-w-0 flex-1 basis-80 items-start gap-2.5">
                    <WinnerFlag className="mt-0.5 size-4 shrink-0 text-pass" />
                    <div className="min-w-0">
                      <p className="font-mono text-[10.5px] tracking-wider text-pass uppercase">
                        Winning patch · {candidate.label}
                        {candidate.tests ? ` · ${candidate.tests} tests passed in the sandbox` : ""}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-[13.5px] leading-snug font-medium text-slate-100" title={candidate.hypothesis}>
                        {candidate.hypothesis}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="line-clamp-2 min-w-0 flex-1 basis-80 text-[12.5px] text-slate-400" title={candidate.hypothesis ?? undefined}>
                    {candidate.error ? (
                      <span className="text-fail">{candidate.error}</span>
                    ) : candidate.hypothesis ? (
                      <>
                        <span className="mr-2 font-mono text-[10.5px] tracking-wider text-slate-500 uppercase">Hypothesis</span>
                        {candidate.hypothesis}
                      </>
                    ) : (
                      <span className="text-slate-500">{candidate.streaming ? "Writing the patch. Code appears here as it streams." : "Waiting…"}</span>
                    )}
                  </p>
                )}
                {candidate.diff && (
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-slate-500">
                      <span className="text-pass">+{diffStats(candidate.diff).added}</span>{" "}
                      <span className="text-fail">−{diffStats(candidate.diff).removed}</span>
                    </span>
                    {duelCandidates.length >= 2 && (
                      <button
                        type="button"
                        onClick={() => setDuelOpen(true)}
                        title="Pit any two patches against each other in fresh sandboxes"
                        className="inline-flex h-7 items-center gap-1.5 rounded border border-edge px-2.5 text-[11.5px] text-slate-300 hover:border-edge-strong hover:text-slate-100"
                      >
                        <DuelMark className="size-3.5" /> Duel
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={downloadPatch}
                      className="inline-flex h-7 items-center gap-1.5 rounded border border-edge px-2.5 text-[11.5px] text-slate-300 hover:border-edge-strong hover:text-slate-100"
                    >
                      <SaveMark className="size-3.5" /> .patch
                    </button>
                    <button
                      type="button"
                      onClick={openReview}
                      className={`inline-flex h-7 items-center gap-1.5 rounded px-2.5 text-[11.5px] font-medium ${
                        candidate.passed ? "bg-pass text-ink hover:bg-emerald-400" : "border border-edge text-slate-300 hover:border-edge-strong"
                      }`}
                    >
                      <SandboxMark className="size-3.5" /> Review & apply
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="min-h-0 min-w-0 flex-1 bg-ink/25 pt-2">
              {candidate ? (
                candidate.diff ? (
                  <DiffView diff={candidate.diff} />
                ) : (
                  <CodeView
                    text={candidate.stream || candidate.reasoning || ""}
                    follow={candidate.streaming}
                    cursor={candidate.streaming}
                    dim={!candidate.stream && !!candidate.reasoning}
                  />
                )
              ) : isCustom ? (
                <CodeEditor
                  key={focus.kind}
                  label={focus.kind === "tests" ? "Test code" : "Buggy source code"}
                  value={focus.kind === "tests" ? custom.testCode : custom.code}
                  disabled={running}
                  onChange={(v) => setCustom((c) => (focus.kind === "tests" ? { ...c, testCode: v } : { ...c, code: v }))}
                />
              ) : (
                <CodeView text={focus.kind === "tests" ? current.testCode : current.code} />
              )}
            </div>
          </section>

          {/* Output panel */}
          <section aria-label="Sandbox output" className={`flex min-h-0 min-w-0 flex-col max-md:flex-1 ${mobileTab === "output" ? "" : "max-md:hidden"} border-t border-edge bg-panel/65 backdrop-blur-sm`}>
            <div className="flex h-8 shrink-0 items-center gap-3 border-b border-edge px-4">
              <span className="text-[10.5px] font-semibold tracking-[0.14em] text-slate-500 uppercase">Sandbox output</span>
              <span className="font-mono text-[11px] text-slate-500">{outputTitle}</span>
              <span className="ml-auto font-mono text-[11px]">{outputMeta}</span>
            </div>
            {state.error && (
              <div role="alert" className="shrink-0 border-b border-fail/30 bg-fail/[0.06] px-4 py-1.5 font-mono text-[11.5px] text-fail">
                {state.error.kind} error: {state.error.message}
              </div>
            )}
            <pre className="scroll-thin min-h-0 flex-1 overflow-auto px-4 py-2 font-mono text-[11.5px] leading-[18px] whitespace-pre-wrap text-slate-400">
              {outputBody}
            </pre>
          </section>
        </div>

        <div className={`min-h-0 border-edge bg-panel/55 backdrop-blur-md md:border-l ${mobileTab === "race" ? "" : "max-md:hidden"}`}>
          <RacePanel
            state={state}
            metas={metas}
            raceStartedAt={raceStartedAt}
            focus={focus}
            fastModel={config.fastModel}
            escalationInfo={config.escalation}
            onFocus={setFocus}
            history={history}
            onClearHistory={clearRaceHistory}
            onExportReport={exportReport}
            onShareReplay={() => void shareReplay()}
            stopOnFirstGreen={stopOnFirstGreen}
            forceEscalation={forceEscalation}
            onStopOnFirstGreenChange={setStopOnFirstGreen}
            onForceEscalationChange={setForceEscalation}
            controlsDisabled={running}
          />
        </div>
      </div>

      {/* ── Status bar ── */}
      <footer className="flex h-6 shrink-0 items-center gap-4 max-md:hidden border-t border-edge bg-panel/80 px-3 font-mono text-[10.5px] text-slate-500 backdrop-blur-md">
        <span className="inline-flex items-center gap-1.5 text-slate-300">
          <span className={`size-1.5 rounded-full ${status.dot}`} />
          {status.label}
        </span>
        {previewResult && (
          <span className={`inline-flex items-center gap-1 ${previewResult.passed ? "text-pass" : "text-fail"}`}>
            {previewResult.passed ? <PassMark className="size-3" /> : <FailMark className="size-3" />}
            {current.modified ? "patched" : "baseline"} {previewResult.testsPassed}/{previewResult.testsTotal}
          </span>
        )}
        <span className="ml-auto">
          lanes {laneModelCount} models · {shortModel(config.fastModel)}
        </span>
        <span>tier 2 {config.escalation ? shortModel(config.escalation.model) : "off"}</span>
        <span>sandbox node:test · 8s limit</span>
      </footer>

      {/* ── Phone tab bar ── */}
      <nav
        aria-label="Workspace"
        className="grid shrink-0 grid-cols-4 border-t border-edge bg-panel/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        {(
          [
            { id: "bugs", label: "Bugs", icon: BugMark },
            { id: "code", label: "Code", icon: FileCodeMark },
            { id: "race", label: "Race", icon: state.winner ? WinnerFlag : TachyonMark },
            { id: "output", label: "Output", icon: OutputMark },
          ] as const
        ).map((t) => {
          const active = mobileTab === t.id;
          const live = t.id === "race" && running;
          const won = t.id === "race" && !!state.winner;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                if (t.id === "code") userPicked.current = true;
                setMobileTab(t.id);
              }}
              aria-current={active ? "page" : undefined}
              className={`relative flex h-14 flex-col items-center justify-center gap-1 transition-colors active:bg-edge/40 ${
                active ? "bg-fast/[0.06] text-fast" : "text-slate-500"
              }`}
            >
              {active && <span aria-hidden className="absolute inset-x-5 top-0 h-0.5 bg-fast" />}
              <span className="relative">
                <t.icon className={`size-[18px] ${won ? "text-pass" : ""}`} />
                {live && <span className="absolute -top-0.5 -right-1 size-2 animate-pulse rounded-full bg-fast" />}
              </span>
              <span className="font-mono text-[10px] tracking-[0.12em] uppercase">{t.label}</span>
            </button>
          );
        })}
      </nav>

      {diffTarget && <DiffModal target={diffTarget} onClose={() => setDiffTarget(null)} onApplyAndVerify={applyAndVerify} />}
      {guideOpen && <GuideModal open={guideOpen} onClose={closeGuide} />}
      {duelOpen && duelCandidates.length >= 2 && (
        <DuelModal candidates={duelCandidates} testCode={current.testCode} filename={current.filename} onClose={() => setDuelOpen(false)} />
      )}
    </div>
  );
}
