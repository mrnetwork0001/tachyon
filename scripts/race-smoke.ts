// Race orchestration test.
//
//   npm run race:smoke                       scripted model output (TEST ONLY) + real sandbox:
//                                            exercises winner detection, bad output, API errors,
//                                            escalation, forced escalation, and event ordering.
//   npm run race:live -- [scenarioId] [--force-escalation]
//                                            real Fireworks / escalation models from .env.local.
//
// In both modes every PASS/FAIL comes from the real sandbox; stub mode only replaces the LLM.

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { resolveEscalation } from "../src/lib/escalation";
import { getFireworksConfig, streamFireworks, type TextStreamer } from "../src/lib/fireworks";
import { laneModelsFromEnv } from "../src/lib/lanes";
import { fmtUsd } from "../src/lib/pricing";
import { runRace, type RaceDeps } from "../src/lib/racer";
import { SCENARIOS, getScenario } from "../src/lib/scenarios";
import type { RaceEvent } from "../src/lib/types";

const live = process.argv.includes("--live");
const forceEscalation = process.argv.includes("--force-escalation");
const stopOnFirstGreen = process.argv.includes("--stop-on-green");
const scenarioArg = process.argv.slice(2).find((a) => !a.startsWith("--"));

function summarize(events: RaceEvent[]) {
  const counts: Record<string, number> = {};
  for (const e of events) counts[e.type] = (counts[e.type] ?? 0) + 1;
  return counts;
}

function printRace(events: RaceEvent[]) {
  for (const e of events) {
    switch (e.type) {
      case "race:start":
        console.log(
          `  race:start   baseline ${e.baselineFailure.testsPassed}/${e.baselineFailure.testsTotal} in ${e.baselineFailure.durationMs}ms, ${e.lanes.length} lanes: ${e.lanes.map((l) => `${l.id}→${l.model.split("/").pop()}`).join(", ")}`,
        );
        break;
      case "lane:testing":
        console.log(`  lane:testing ${e.laneId.padEnd(10)} gen ${e.generationMs}ms @ ${e.tokPerSec} tok/s — ${e.hypothesis ?? "(no hypothesis)"}`);
        break;
      case "lane:result":
        console.log(
          `  lane:result  ${e.laneId.padEnd(10)} ${e.cancelled ? "STOPPED" : e.passed ? "PASS" : "FAIL"} ${e.testsPassed}/${e.testsTotal} test ${e.testDurationMs}ms total ${e.totalMs}ms${e.isWinner ? "  [WINNER]" : ""}${e.error ? `  (${e.error})` : ""}`,
        );
        break;
      case "escalation:start":
        console.log(`  escalation:start ${e.model.label} — ${e.reason}`);
        break;
      case "escalation:result":
        console.log(`  escalation:result ${e.passed ? "PASS" : "FAIL"} ${e.testsPassed}/${e.testsTotal} in ${e.totalMs}ms${e.error ? ` (${e.error})` : ""}`);
        break;
      case "race:complete":
        console.log(
          `  race:complete winner=${e.winnerLaneId} ttgp=${e.ttgpMs}ms agg=${e.aggregateTokPerSec} tok/s seq=${e.sequentialEstimateMs}ms par=${e.parallelWallMs}ms speedup=${e.speedupFactor}× cost≈${fmtUsd(e.estimatedCostUsd)} frontier≈${fmtUsd(e.frontierEstimateUsd)} stopped=${e.stoppedLanes?.length ?? 0} saved≈${e.estimatedTokensSaved ?? 0} tok`,
        );
        break;
      case "race:error":
        console.log(`  race:error [${e.kind}] ${e.message}`);
        break;
    }
  }
}

async function collect(scenarioId: string, deps: RaceDeps, force = false, stop = false) {
  const s = getScenario(scenarioId)!;
  const events: RaceEvent[] = [];
  await runRace(
    { scenarioId, code: s.code, testCode: s.testCode, filename: s.filename, forceEscalationDemo: force, stopOnFirstGreen: stop },
    (e) => events.push(e),
    deps,
  );
  return events;
}

// ─── Stub mode ──────────────────────────────────────────────────────────────

type Script = { kind: "text"; text: string; delayMs?: number } | { kind: "throw"; message: string };

/** TEST-ONLY scripted streamer: replays fixed text in small chunks, like a real stream. */
function scriptedStreamer(pick: (system: string) => Script): TextStreamer {
  return async (req, onProgress) => {
    const script = pick(req.system);
    const started = performance.now();
    if (script.kind === "throw") {
      await new Promise((r) => setTimeout(r, 20));
      throw new Error(script.message);
    }
    const chunks = script.text.match(/[\s\S]{1,12}/g) ?? [];
    let tokens = 0;
    for (const chunk of chunks) {
      if (req.signal?.aborted) throw new Error("aborted");
      await new Promise((r) => setTimeout(r, script.delayMs ?? 1));
      tokens++;
      const elapsedMs = Math.round(performance.now() - started);
      onProgress({ chunk, reasoning: false, totalTokens: tokens, tokPerSec: Math.round(tokens / Math.max(elapsedMs / 1000, 0.05)), elapsedMs });
    }
    const elapsedMs = Math.round(performance.now() - started);
    return { text: script.text, totalTokens: tokens, exactTokens: false, tokPerSec: Math.round(tokens / Math.max(elapsedMs / 1000, 0.05)), elapsedMs, ttftMs: 1 };
  };
}

const fence = (code: string, hypothesis: string) => "```ts\n// HYPOTHESIS: " + hypothesis + "\n" + code + "```\n";

let failures = 0;
function expect(ok: boolean, label: string) {
  if (!ok) failures++;
  console.log(`  ${ok ? "ok" : "UNEXPECTED"} ${label}`);
}

async function stubMode() {
  const id = "token-bucket";
  const scenario = getScenario(id)!;
  const fix = readFileSync(path.join(__dirname, "reference", `${id}.ts`), "utf8");
  const buggy = scenario.code;
  const lane = (system: string) => system.match(/"(\w+)" lane/)?.[1] ?? "";

  console.log("━━ A. Mixed lanes: one winner, bad output, API error ━━");
  const mixed = await collect(id, {
    fastModel: "stub/scripted",
    escalation: null,
    fastStreamer: scriptedStreamer((system) => {
      switch (lane(system)) {
        case "Surgical": return { kind: "text", text: fence(buggy, "no-op patch (should fail)") };
        case "Structural": return { kind: "text", text: fence(fix, "commit tokens before awaiting; clamp + advance refill") };
        case "Defensive": return { kind: "text", text: "I think the bug is in refill. Here is my explanation without code." };
        case "Rewrite": return { kind: "throw", message: "429 rate limited (simulated)" };
        default: return { kind: "text", text: fence(fix, "same fix, slower lane"), delayMs: 4 };
      }
    }),
  });
  printRace(mixed);
  const results = mixed.filter((e) => e.type === "lane:result");
  const complete = mixed.at(-1);
  expect(mixed[0].type === "race:start", "first event is race:start");
  expect(results.length === 5, "5 lane:result events");
  expect(results.filter((e) => e.type === "lane:result" && e.isWinner).length === 1, "exactly one winner");
  expect(complete?.type === "race:complete" && complete.winnerLaneId === "structural", "structural wins (first real PASS)");
  expect(results.some((e) => e.type === "lane:result" && e.laneId === "contrarian" && e.passed && !e.isWinner), "later passing lane is PASSED but not WINNER");
  expect(results.some((e) => e.type === "lane:result" && e.laneId === "defensive" && /no fenced code block/.test(e.error ?? "")), "missing code block reported as lane error");
  expect(results.some((e) => e.type === "lane:result" && e.laneId === "rewrite" && /429/.test(e.error ?? "")), "API error reported as lane error");
  expect(!mixed.some((e) => e.type === "escalation:start"), "no escalation when a lane wins");
  expect(mixed.filter((e) => e.type === "lane:token").length > 0, "lane:token events streamed");
  console.log("  event counts:", summarize(mixed));

  console.log("\n━━ B. All lanes fail → Tier 2 escalation wins ━━");
  const escalated = await collect(id, {
    fastModel: "stub/scripted",
    fastStreamer: scriptedStreamer(() => ({ kind: "text", text: fence(buggy, "wrong guess") })),
    escalation: {
      info: { provider: "anthropic", model: "stub/escalation", label: "Stub escalation (test)" },
      streamer: scriptedStreamer((system) => {
        expect(system.includes("Tier 2 escalation"), "escalation received escalation prompt");
        return { kind: "text", text: fence(fix, "combined root cause") };
      }),
    },
  });
  printRace(escalated);
  const escEnd = escalated.at(-1);
  expect(escalated.some((e) => e.type === "escalation:start" && e.failedLanesCount === 5), "escalation:start after 5 failures");
  expect(escalated.some((e) => e.type === "escalation:result" && e.passed), "escalation patch PASSES in sandbox");
  expect(escEnd?.type === "race:complete" && escEnd.winnerLaneId === "escalation" && escEnd.ttgpMs !== null, "winner = escalation with TTGP");

  console.log("\n━━ C. Forced escalation demo: lane results stay real ━━");
  const forced = await collect(
    id,
    {
      fastModel: "stub/scripted",
      fastStreamer: scriptedStreamer((system) => (lane(system) === "Surgical" ? { kind: "text", text: fence(fix, "fix") } : { kind: "text", text: fence(buggy, "nope") })),
      escalation: {
        info: { provider: "fireworks-fallback", model: "stub/escalation", label: "Stub escalation (test)" },
        streamer: scriptedStreamer(() => ({ kind: "text", text: fence(buggy, "also wrong") })),
      },
    },
    true,
  );
  printRace(forced);
  const forcedEnd = forced.at(-1);
  expect(forced.some((e) => e.type === "escalation:start" && e.forced), "escalation runs when forced");
  expect(forced.some((e) => e.type === "escalation:result" && !e.passed), "failing escalation patch honestly FAILS");
  expect(forcedEnd?.type === "race:complete" && forcedEnd.winnerLaneId === "surgical", "real lane winner is kept");

  console.log("\n━━ E. Stop on first green + per-lane models ━━");
  const stopped = await collect(
    id,
    {
      fastModel: "stub/scripted",
      laneModels: { surgical: "stub/model-a", structural: "stub/model-b" },
      fastStreamer: scriptedStreamer((system) =>
        lane(system) === "Surgical"
          ? { kind: "text", text: fence(fix, "fast correct fix") }
          : { kind: "text", text: fence(buggy, "slow lane") + "\n".repeat(400), delayMs: 15 },
      ),
      escalation: null,
    },
    false,
    true,
  );
  printRace(stopped);
  const stopEnd = stopped.at(-1);
  const startEv = stopped[0];
  expect(
    startEv.type === "race:start" && startEv.lanes.find((l) => l.id === "surgical")?.model === "stub/model-a" &&
      startEv.lanes.find((l) => l.id === "rewrite")?.model === "stub/scripted",
    "per-lane models reach race:start (override + fallback)",
  );
  expect(stopped.filter((e) => e.type === "lane:result" && e.cancelled).length === 4, "4 slower lanes stopped after the first green");
  expect(stopEnd?.type === "race:complete" && stopEnd.winnerLaneId === "surgical" && (stopEnd.stoppedLanes?.length ?? 0) === 4, "race:complete lists stopped lanes");
  expect(stopEnd?.type === "race:complete" && !stopped.some((e) => e.type === "escalation:start"), "stopped lanes do not trigger escalation");

  console.log("\n━━ D. Already-passing baseline is rejected ━━");
  const events: RaceEvent[] = [];
  await runRace({ code: fix, testCode: scenario.testCode }, (e) => events.push(e), {
    fastModel: "stub/scripted",
    fastStreamer: scriptedStreamer(() => ({ kind: "text", text: "" })),
    escalation: null,
  });
  expect(events.length === 1 && events[0].type === "race:error" && events[0].kind === "input", "race:error(input) for green baseline");

  console.log(failures === 0 ? "\nPASS: race orchestration verified (stub LLM, real sandbox)." : `\nFAIL: ${failures} unexpected result(s).`);
  process.exit(failures === 0 ? 0 : 1);
}

// ─── Live mode ──────────────────────────────────────────────────────────────

async function liveMode() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const fw = getFireworksConfig();
  if (!fw.configured) {
    console.error("FIREWORKS_API_KEY is not set (.env.local). Live race not possible.");
    process.exit(2);
  }
  const ids = scenarioArg ? [scenarioArg] : SCENARIOS.map((s) => s.id);
  for (const id of ids) {
    if (!getScenario(id)) throw new Error(`Unknown scenario ${id}`);
    console.log(`\n━━ LIVE ${id} — ${fw.fastModel}${forceEscalation ? " (forced escalation)" : ""} ━━`);
    const events = await collect(
      id,
      { fastStreamer: streamFireworks, fastModel: fw.fastModel, laneModels: laneModelsFromEnv(process.env), escalation: resolveEscalation() },
      forceEscalation,
      stopOnFirstGreen,
    );
    printRace(events);
  }
}

(live ? liveMode() : stubMode()).catch((err) => {
  console.error(err);
  process.exit(1);
});
