// Builds a downloadable Markdown race report from the client-side race state.
// Pure and client-safe: no Node imports.

import type { RaceUIState, UILaneState } from "./raceState";
import type { AppConfigStatus, LaneId, LaneStatus } from "./types";
import { fmtInt, fmtSeconds, shortModel } from "./format";
import { laneModelLabel } from "./lanes";
import { fmtUsd } from "./pricing";

export interface RaceReportInput {
  /** Scenario title, e.g. "Async Token-Bucket Rate Limiter". */
  title: string;
  /** Display filename of the module under test, e.g. "rate-limiter.ts". */
  filename: string;
  /** Buggy source before any patch. */
  originalCode: string;
  testCode: string;
  state: RaceUIState;
  config: AppConfigStatus;
  generatedAt?: Date;
}

const MAX_OUTPUT_CHARS = 4000;
const MAX_SOURCE_CHARS = 12000;

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max).trimEnd()}\n…[truncated]`;
}

/** Fenced block; uses a longer fence when the content itself contains backtick fences. */
function fence(lang: string, content: string): string {
  const longest = Math.max(0, ...(content.match(/`{3,}/g) ?? []).map((m) => m.length));
  const ticks = "`".repeat(Math.max(3, longest + 1));
  return `${ticks}${lang}\n${content.replace(/\s+$/, "")}\n${ticks}`;
}

function orDash(value: string | null | undefined): string {
  return value && value.trim() ? value.trim() : "—";
}

function laneHeading(lane: UILaneState): string {
  const status: LaneStatus = lane.status;
  return `L${lane.index} ${lane.name} — ${status}`;
}

function laneModelLine(model: string): string {
  return `\`${model}\` (${laneModelLabel(model)})`;
}

function combinedOutput(stdout: string, stderr: string): string {
  const parts: string[] = [];
  if (stdout.trim()) parts.push(stdout.trimEnd());
  if (stderr.trim()) parts.push(`--- stderr ---\n${stderr.trimEnd()}`);
  return parts.join("\n\n");
}

function winnerLabel(state: RaceUIState): string {
  const winner: LaneId | "escalation" | null = state.complete ? state.complete.winnerLaneId : state.winner;
  if (winner === null) return state.complete ? "none" : "—";
  if (winner === "escalation") {
    const label = state.escalation?.model.label ?? "unknown model";
    return `Tier 2 escalation — ${label}`;
  }
  const lane = state.lanes[winner];
  if (!lane) return winner;
  return `L${lane.index} ${lane.name} — ${laneModelLabel(lane.model)} (${shortModel(lane.model)})`;
}

function summarySection(input: RaceReportInput): string[] {
  const { state, config } = input;
  const c = state.complete;
  const rows: [string, string][] = [
    ["Winner", winnerLabel(state)],
    ["First green patch (TTGP, measured)", c ? fmtSeconds(c.ttgpMs, 3) : fmtSeconds(state.ttgpMs, 3)],
    ["Aggregate tok/s (measured)", c ? `${fmtInt(c.aggregateTokPerSec)} tok/s` : "—"],
    [
      "Sequential estimate (est.)",
      c
        ? `${fmtSeconds(c.sequentialEstimateMs)} (parallel wall ${fmtSeconds(c.parallelWallMs)})`
        : "—",
    ],
    ["Speedup vs sequential (est.)", c ? `${c.speedupFactor.toFixed(2)}×` : "—"],
    ["Total tokens", c ? fmtInt(c.totalTokens) : "—"],
    ["Prompt tokens", c && c.totalPromptTokens !== undefined ? fmtInt(c.totalPromptTokens) : "—"],
    ["Estimated cost (USD, est.)", c ? fmtUsd(c.estimatedCostUsd) : "—"],
    ["Frontier comparison (USD, est.)", c ? fmtUsd(c.frontierEstimateUsd) : "—"],
  ];
  if (c?.stoppedLanes && c.stoppedLanes.length > 0) {
    const saved = c.estimatedTokensSaved !== undefined ? ` (est. ${fmtInt(c.estimatedTokensSaved)} tokens saved)` : "";
    rows.push(["Stopped on first green", `${c.stoppedLanes.join(", ")}${saved}`]);
  }
  if (state.error) rows.push(["Error", `${state.error.message} (${state.error.kind})`]);
  if (!config.fireworksConfigured) rows.push(["Config", "FIREWORKS_API_KEY was not configured"]);

  return [
    "## Summary",
    "",
    "| Field | Value |",
    "| --- | --- |",
    ...rows.map(([k, v]) => `| ${k} | ${v.replace(/\|/g, "\\|").replace(/\n/g, " ")} |`),
    "",
  ];
}

function baselineSection(state: RaceUIState): string[] {
  const b = state.baseline;
  if (!b) return ["## Baseline (real sandbox run)", "", "No baseline run was recorded.", ""];
  return [
    "## Baseline (real sandbox run)",
    "",
    `- Tests passed: ${b.testsPassed} / ${b.testsTotal}`,
    `- Duration: ${b.durationMs} ms (${fmtSeconds(b.durationMs, 3)})`,
    "",
    fence("text", truncate(b.failureSummary || "(no failure summary)", MAX_OUTPUT_CHARS)),
    "",
  ];
}

function laneSection(lane: UILaneState): string[] {
  const lines: string[] = [
    `### ${laneHeading(lane)}`,
    "",
    `- **Strategy:** ${lane.strategy}`,
    `- **Model:** ${laneModelLine(lane.model)}`,
    `- **Hypothesis:** ${orDash(lane.hypothesis)}`,
    `- **Tokens:** ${fmtInt(lane.totalTokens)}`,
    `- **tok/s:** ${lane.tokPerSec > 0 ? fmtInt(lane.tokPerSec) : "—"}`,
    `- **Generation ms:** ${lane.generationMs !== null ? fmtInt(lane.generationMs) : "—"}`,
    `- **Test ms:** ${lane.testDurationMs !== null ? fmtInt(lane.testDurationMs) : "—"}`,
    `- **Total ms:** ${lane.totalMs !== null ? fmtInt(lane.totalMs) : "—"}`,
    `- **Tests passed/total:** ${lane.testsPassed !== null || lane.testsTotal !== null ? `${lane.testsPassed ?? "—"} / ${lane.testsTotal ?? "—"}` : "—"}`,
  ];
  if (lane.error) lines.push(`- **Error:** ${lane.error.replace(/\n/g, " ")}`);
  lines.push("");
  if (lane.diff) lines.push("**Diff**", "", fence("diff", lane.diff), "");
  const output = combinedOutput(lane.stdout, lane.stderr);
  if (output) lines.push("**Sandbox output**", "", fence("text", truncate(output, MAX_OUTPUT_CHARS)), "");
  return lines;
}

function lanesSection(state: RaceUIState): string[] {
  const order: LaneId[] = state.laneOrder.length > 0 ? state.laneOrder : (Object.keys(state.lanes) as LaneId[]);
  const lanes = order
    .map((id) => state.lanes[id])
    .filter((l): l is UILaneState => Boolean(l))
    .sort((a, b) => a.index - b.index);
  const out = ["## Lanes", ""];
  if (lanes.length === 0) return [...out, "No lanes ran.", ""];
  for (const lane of lanes) out.push(...laneSection(lane));
  return out;
}

function escalationSection(state: RaceUIState): string[] {
  const esc = state.escalation;
  if (!esc) return [];
  const lines: string[] = [
    "## Tier 2 escalation",
    "",
    `- **Model:** ${esc.model.label} (\`${esc.model.model}\`)`,
    `- **Provider:** ${esc.model.provider}`,
    `- **Reason:** ${orDash(esc.reason)}`,
    `- **Forced:** ${esc.forced ? "yes" : "no"}`,
    `- **Status:** ${esc.isWinner ? "winner" : esc.status}`,
    `- **Hypothesis:** ${orDash(esc.hypothesis)}`,
    `- **Tokens:** ${fmtInt(esc.totalTokens)}`,
    `- **tok/s:** ${esc.tokPerSec > 0 ? fmtInt(esc.tokPerSec) : "—"}`,
    `- **Total ms:** ${esc.totalMs !== null ? fmtInt(esc.totalMs) : "—"}`,
    `- **Tests passed/total:** ${esc.testsPassed !== null || esc.testsTotal !== null ? `${esc.testsPassed ?? "—"} / ${esc.testsTotal ?? "—"}` : "—"}`,
  ];
  if (esc.error) lines.push(`- **Error:** ${esc.error.replace(/\n/g, " ")}`);
  lines.push("");
  if (esc.diff) lines.push("**Diff**", "", fence("diff", esc.diff), "");
  const output = combinedOutput(esc.stdout, esc.stderr);
  if (output) lines.push("**Sandbox output**", "", fence("text", truncate(output, MAX_OUTPUT_CHARS)), "");
  return lines;
}

function measuredSection(): string[] {
  return [
    "## Measured vs estimated",
    "",
    "- Lane durations, aggregate tok/s, TTGP and test results are **measured** from real model streams and real sandbox runs.",
    "- Sequential time is the **sum of lane durations** (an estimate of running the lanes one after another).",
    "- Speedup is the **sequential estimate ÷ parallel wall time** (an estimate).",
    "- USD costs are **estimates** from Fireworks list prices and a frontier list-price comparison for the same token counts — they are not invoices.",
    "",
  ];
}

export function buildRaceReport(input: RaceReportInput): string {
  const generated = input.generatedAt ?? new Date();
  const stamp = generated.toISOString().replace("T", " ").replace(/\.\d+Z$/, " UTC");
  const parts: string[] = [
    `# Tachyon race report — ${input.title}`,
    "",
    `Generated ${stamp} · \`${input.filename}\``,
    "",
    ...summarySection(input),
    ...baselineSection(input.state),
    ...lanesSection(input.state),
    ...escalationSection(input.state),
    "## Buggy source (original)",
    "",
    fence("ts", truncate(input.originalCode, MAX_SOURCE_CHARS)),
    "",
    "## Test suite",
    "",
    fence("ts", truncate(input.testCode, MAX_SOURCE_CHARS)),
    "",
    ...measuredSection(),
    "---",
    "",
    "Generated by Tachyon — every PASS/FAIL in this report came from executing the tests in an isolated sandbox.",
    "",
  ];
  return parts.join("\n");
}

export function reportFilename(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${slug || "race"}-race-report.md`;
}
