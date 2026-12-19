"use client";

// Read-only shareable race replay. The finished race's timed SSE events live in the URL hash
// (`/replay#r=<deflate+base64url>`); nothing is sent to the server.

import { PauseMark, PlayMark, ResetMark, SkipMark } from "@/components/icons";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { CodeView } from "@/components/ide/CodeView";
import { DiffView, diffStats } from "@/components/ide/DiffView";
import { RacePanel, type Focus } from "@/components/ide/RacePanel";
import { fmtSeconds } from "@/lib/format";
import { initialRaceState, isRunning, raceReducer } from "@/lib/raceState";
import { decodeReplay, REPLAY_HASH_PREFIX, type TimedEvent } from "@/lib/replay";
import type { LaneMeta } from "@/lib/types";

const SPEEDS = [1, 2, 4] as const;
type Speed = (typeof SPEEDS)[number];

function Logo() {
  return (
    <Link href="/" title="Tachyon home" className="flex shrink-0 items-center gap-2 pr-1">
      <span className="flex size-6 items-center justify-center rounded border border-fast/40 bg-fast/10">
        <svg viewBox="0 0 24 24" className="size-3.5 text-fast" fill="none" stroke="currentColor" strokeWidth={2.4} aria-hidden>
          <path d="M3 12h6M2 7h9M4 17h7" strokeLinecap="round" />
          <path d="M13 3l8 9-8 9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="font-mono text-[12px] font-bold tracking-[0.2em] text-slate-100">TACHYON</span>
    </Link>
  );
}

export default function ReplayPage() {
  const [events, setEvents] = useState<TimedEvent[] | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>(1);
  const [state, dispatch] = useReducer(raceReducer, initialRaceState);
  const [raceStartedAt, setRaceStartedAt] = useState<number | null>(null);
  const [focus, setFocus] = useState<Focus>({ kind: "source" });
  /** performance.now() when the last event was applied (for accurate remaining delays on speed change). */
  const lastAppliedAt = useRef(0);
  const pausedAt = useRef(0);

  // Decode the hash once on mount and start playing.
  useEffect(() => {
    let cancelled = false;
    const hash = window.location.hash.replace(/^#/, "");
    if (!hash.startsWith(REPLAY_HASH_PREFIX)) {
      setInvalid(true);
      return;
    }
    decodeReplay(hash.slice(REPLAY_HASH_PREFIX.length))
      .then((list) => {
        if (cancelled) return;
        if (list.length === 0) {
          setInvalid(true);
          return;
        }
        const now = performance.now();
        setEvents(list);
        setIndex(0);
        setRaceStartedAt(now);
        lastAppliedAt.current = now;
        setPlaying(true);
      })
      .catch(() => {
        if (!cancelled) setInvalid(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Playback clock: schedule the next event at its recorded offset (scaled by speed).
  useEffect(() => {
    if (!playing || !events) return;
    if (index >= events.length) {
      setPlaying(false);
      return;
    }
    const prevT = index > 0 ? events[index - 1].t : events[index].t;
    const target = Math.max(0, (events[index].t - prevT) / speed);
    const remaining = Math.max(0, target - (performance.now() - lastAppliedAt.current));
    const id = setTimeout(() => {
      const event = events[index].e;
      lastAppliedAt.current = performance.now();
      dispatch({ type: "event", event });
      setIndex(index + 1);
    }, remaining);
    return () => clearTimeout(id);
  }, [playing, index, events, speed]);

  const metas: LaneMeta[] = useMemo(() => {
    const start = events?.find((ev) => ev.e.type === "race:start");
    return start && start.e.type === "race:start" ? start.e.lanes : [];
  }, [events]);

  const togglePlay = useCallback(() => {
    if (!events) return;
    const now = performance.now();
    if (playing) {
      pausedAt.current = now;
      setPlaying(false);
      return;
    }
    if (index >= events.length) {
      // Finished: play again from the top.
      dispatch({ type: "reset" });
      setIndex(0);
      setFocus({ kind: "source" });
      setRaceStartedAt(now);
      lastAppliedAt.current = now;
      setPlaying(true);
      return;
    }
    setRaceStartedAt((prev) => (prev === null ? now : prev + (now - pausedAt.current)));
    lastAppliedAt.current = now;
    setPlaying(true);
  }, [events, playing, index]);

  const skipToResult = useCallback(() => {
    if (!events) return;
    for (let i = index; i < events.length; i++) dispatch({ type: "event", event: events[i].e });
    setIndex(events.length);
    setPlaying(false);
  }, [events, index]);

  const restart = useCallback(() => {
    if (!events) return;
    const now = performance.now();
    dispatch({ type: "reset" });
    setIndex(0);
    setFocus({ kind: "source" });
    setRaceStartedAt(now);
    lastAppliedAt.current = now;
    setPlaying(true);
  }, [events]);

  if (invalid) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-ink px-4 text-slate-200">
        <div className="w-full max-w-md rounded-lg border border-edge bg-panel p-6 text-center">
          <div className="mx-auto mb-4 flex size-9 items-center justify-center rounded border border-edge bg-ink">
            <svg viewBox="0 0 24 24" className="size-4 text-slate-500" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
              <path d="M13 3l8 9-8 9" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M3 12h10" strokeLinecap="round" />
            </svg>
          </div>
          <p className="text-[14px] text-slate-200">This replay link is missing or invalid.</p>
          <p className="mt-1.5 text-[12.5px] text-slate-500">Replays are recorded from a finished race and carried entirely in the link.</p>
          <Link
            href="/app"
            className="mt-5 inline-flex h-8 items-center rounded bg-fast px-3.5 text-[12.5px] font-semibold text-ink hover:bg-cyan-300"
          >
            Open Tachyon
          </Link>
        </div>
      </div>
    );
  }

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
        isWinner: focusedLane.isWinner,
      }
    : focusedT2
      ? {
          label: `T2 ${focusedT2.model.label}`,
          tone: "closed" as const,
          streaming: focusedT2.status === "streaming",
          code: focusedT2.code,
          stream: focusedT2.code ?? focusedT2.output,
          reasoning: focusedT2.reasoning,
          diff: focusedT2.diff,
          hypothesis: focusedT2.hypothesis,
          error: focusedT2.error,
          isWinner: focusedT2.isWinner,
        }
      : null;

  let hint = "Replaying…";
  if (state.phase === "complete") {
    if (state.winner === "escalation") {
      hint = `Tier 2 escalation won in ${fmtSeconds(state.ttgpMs)} — pick Tier 2 on the right to see its patch`;
    } else if (state.winner) {
      const lane = state.lanes[state.winner];
      hint = lane
        ? `L${lane.index} ${lane.name} won in ${fmtSeconds(state.ttgpMs)} — pick a lane on the right to see its patch`
        : `Won in ${fmtSeconds(state.ttgpMs)} — pick a lane on the right to see its patch`;
    } else {
      hint = "No passing patch in this race.";
    }
  } else if (state.phase === "error" && state.error) {
    hint = `${state.error.kind} error: ${state.error.message}`;
  }

  const finished = events !== null && index >= events.length;

  return (
    <div className="relative isolate flex h-dvh flex-col overflow-hidden bg-ink text-slate-200">
      <div aria-hidden className="app-stage" />
      {/* ── Top bar ── */}
      <header className="flex h-11 shrink-0 items-center gap-2 overflow-x-auto border-b border-edge bg-panel/70 px-3 backdrop-blur-md sm:gap-3">
        <Logo />
        <span className="hidden items-center gap-1.5 font-mono text-[11px] whitespace-nowrap text-slate-500 sm:inline-flex">
          <span className="text-slate-700">/</span>
          <span className="text-slate-400">Recorded race replay</span>
        </span>

        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={togglePlay}
            disabled={!events}
            aria-label={playing ? "Pause" : finished ? "Replay from start" : "Play"}
            title={playing ? "Pause" : finished ? "Replay from start" : "Play"}
            className="inline-flex h-7 items-center gap-1.5 rounded bg-fast px-2.5 text-[12px] font-semibold text-ink hover:bg-cyan-300 disabled:opacity-40"
          >
            {playing ? <PauseMark className="size-3 fill-current" /> : <PlayMark className="size-3 fill-current" />}
            <span className="max-sm:hidden">{playing ? "Pause" : finished ? "Replay" : "Play"}</span>
          </button>

          <div className="flex h-7 items-center rounded border border-edge" role="group" aria-label="Playback speed">
            {SPEEDS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSpeed(s)}
                aria-pressed={speed === s}
                className={`h-full px-2 font-mono text-[11px] transition-colors ${
                  speed === s ? "bg-fast/15 text-fast" : "text-slate-500 hover:text-slate-200"
                }`}
              >
                {s}×
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={skipToResult}
            disabled={!events || finished}
            title="Skip to result"
            className="inline-flex h-7 items-center gap-1.5 rounded border border-edge px-2.5 text-[11.5px] text-slate-300 hover:border-edge-strong hover:text-slate-100 disabled:opacity-40"
          >
            <SkipMark className="size-3.5" />
            <span className="max-sm:hidden">Skip to result</span>
          </button>
          <button
            type="button"
            onClick={restart}
            disabled={!events}
            aria-label="Restart replay"
            title="Restart replay"
            className="inline-flex size-7 items-center justify-center rounded border border-edge text-slate-400 hover:border-edge-strong hover:text-slate-100 disabled:opacity-40"
          >
            <ResetMark className="size-3.5" />
          </button>

          <Link
            href="/app"
            className="ml-1 inline-flex h-7 items-center rounded bg-fast px-3 text-[12px] font-semibold whitespace-nowrap text-ink hover:bg-cyan-300"
          >
            Run your own race
          </Link>
        </div>
      </header>

      {/* ── Body: on phones the race panel stacks above the patch; on desktop it is the right sidebar ── */}
      <div className="flex min-h-0 flex-1 flex-col md:flex-row-reverse">
        <div className="min-h-0 shrink-0 border-edge bg-panel/60 backdrop-blur-md max-md:max-h-[45dvh] max-md:overflow-auto max-md:border-b md:w-[340px] md:border-l">
          <RacePanel
            state={state}
            metas={metas}
            raceStartedAt={raceStartedAt}
            focus={focus}
            fastModel={metas[0]?.model ?? ""}
            escalationInfo={null}
            onFocus={setFocus}
          />
        </div>

        <main aria-label="Replay patch" className="flex min-h-0 min-w-0 flex-1 flex-col bg-ink/25">
          {events === null ? (
            <div className="flex flex-1 items-center justify-center font-mono text-[12px] text-slate-500">Loading replay…</div>
          ) : candidate ? (
            candidate.diff ? (
              <>
                <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-edge bg-panel/60 px-4 py-2.5">
                  <span className={`font-mono text-[11.5px] font-medium ${candidate.tone === "closed" ? "text-closed" : "text-fast"}`}>
                    {candidate.label}
                    {candidate.isWinner && <span className="ml-2 text-pass">winner</span>}
                  </span>
                  {candidate.hypothesis && (
                    <p className="line-clamp-2 min-w-0 flex-1 basis-80 text-[12.5px] text-slate-400" title={candidate.hypothesis}>
                      <span className="mr-2 font-mono text-[10.5px] tracking-wider text-slate-500 uppercase">Hypothesis</span>
                      {candidate.hypothesis}
                    </p>
                  )}
                  <span className="ml-auto font-mono text-[11px] text-slate-500">
                    <span className="text-pass">+{diffStats(candidate.diff).added}</span>{" "}
                    <span className="text-fail">−{diffStats(candidate.diff).removed}</span>
                  </span>
                </div>
                <div className="min-h-0 min-w-0 flex-1 pt-2">
                  <DiffView diff={candidate.diff} />
                </div>
              </>
            ) : candidate.code || candidate.stream || candidate.streaming ? (
              <>
                <div className="flex shrink-0 items-center gap-3 border-b border-edge bg-panel/60 px-4 py-2.5">
                  <span className={`font-mono text-[11.5px] font-medium ${candidate.tone === "closed" ? "text-closed" : "text-fast"}`}>
                    {candidate.label}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">{candidate.streaming ? "live" : "patch"}</span>
                </div>
                <div className="min-h-0 min-w-0 flex-1 pt-2">
                  <CodeView
                    text={candidate.stream || candidate.reasoning || ""}
                    follow={false}
                    cursor={candidate.streaming}
                    dim={!candidate.stream && !!candidate.reasoning}
                  />
                </div>
              </>
            ) : (
              <div className="flex flex-1 items-center justify-center px-6 text-center">
                <p className={`max-w-md font-mono text-[12.5px] ${candidate.error ? "text-fail" : "text-slate-500"}`}>
                  {candidate.error ?? (candidate.streaming ? "Writing the patch…" : "No patch was produced.")}
                </p>
              </div>
            )
          ) : (
            <div className="flex flex-1 items-center justify-center px-6 text-center">
              <div>
                <p className={`text-[13.5px] ${state.phase === "error" ? "text-fail" : state.phase === "complete" ? "text-slate-200" : "text-slate-400"}`}>
                  {hint}
                </p>
                {state.phase === "complete" && isRunning(state) === false && state.ttgpMs !== null && (
                  <p className="mt-2 font-mono text-[11px] text-slate-500">
                    time to first green patch {fmtSeconds(state.ttgpMs)}
                  </p>
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
