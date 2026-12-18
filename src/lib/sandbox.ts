// Isolated test sandbox: writes a candidate module + its test suite into a unique temp dir,
// runs the real node:test suite (via tsx), and reports what actually happened.
//
// Safety guarantees:
//  - Only two fixed filenames are ever written: solution.ts and solution.test.ts.
//  - The test process is spawned with shell: false and a minimal env (no API keys leak in).
//  - Hard wall-clock timeout (≤ 8s); the whole process group is SIGKILLed on expiry.
//  - The temp dir is always removed in `finally`.

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { SandboxInput, SandboxResult, SandboxRunner } from "./types";

export const SANDBOX_TIMEOUT_MS = 8_000;
const MAX_SOURCE_BYTES = 200 * 1024;
const MAX_OUTPUT_BYTES = 256 * 1024;
const MAX_SUMMARY_CHARS = 4_000;

const SOLUTION_FILE = "solution.ts";
const TEST_FILE = "solution.test.ts";

interface RunnerCommand {
  runner: SandboxRunner;
  command: string;
  args: string[];
}

/**
 * Prefer tsx (full TS support incl. enums/parameter properties, ~120ms startup when invoked
 * directly through node rather than npx). Fall back to Node's native type stripping.
 */
function resolveRunner(): RunnerCommand {
  const testFlags = [
    "--test",
    "--test-isolation=none", // run in-process: no extra subprocess per file
    "--test-force-exit", // don't hang on leaked timers/handles from candidate code
    "--test-reporter=spec",
    TEST_FILE,
  ];
  const tsxCli = path.join(process.cwd(), "node_modules", "tsx", "dist", "cli.mjs");
  if (existsSync(tsxCli)) {
    return { runner: "tsx", command: process.execPath, args: [tsxCli, ...testFlags] };
  }
  return {
    runner: "node-strip-types",
    command: process.execPath,
    args: ["--experimental-strip-types", "--no-warnings", ...testFlags],
  };
}

function sandboxEnv(sandboxDir: string): NodeJS.ProcessEnv {
  // Deliberately minimal: candidate code must never see FIREWORKS/ANTHROPIC/OPENAI keys.
  return {
    PATH: process.env.PATH ?? "/usr/bin:/bin",
    HOME: sandboxDir,
    TMPDIR: tmpdir(),
    NODE_ENV: "test",
    NO_COLOR: "1",
    FORCE_COLOR: "0",
  };
}

function appendCapped(current: string, chunk: Buffer): string {
  if (current.length >= MAX_OUTPUT_BYTES) return current;
  const next = current + chunk.toString("utf8");
  return next.length > MAX_OUTPUT_BYTES ? next.slice(0, MAX_OUTPUT_BYTES) + "\n…[output truncated]" : next;
}

function readCount(output: string, label: string): number | null {
  const match = output.match(new RegExp(`^ℹ ${label} (\\d+)`, "m"));
  return match ? Number(match[1]) : null;
}

function buildFailureSummary(stdout: string, stderr: string, sandboxDir: string): string {
  const marker = stdout.indexOf("✖ failing tests:");
  let summary = marker >= 0 ? stdout.slice(marker) : "";
  if (!summary.trim()) {
    const tail = stderr.trim() || stdout.trim();
    summary = tail.slice(-MAX_SUMMARY_CHARS);
  }
  // Drop node-internal / node_modules frames and the random sandbox path: they are noise for
  // both humans and the patch models.
  summary = summary
    .split("\n")
    .filter((line) => !/^\s+at .*(node:internal|node_modules|node:async_hooks)/.test(line))
    .join("\n")
    .split(sandboxDir + path.sep)
    .join("");
  return summary.length > MAX_SUMMARY_CHARS ? summary.slice(0, MAX_SUMMARY_CHARS) + "\n…" : summary.trim();
}

export async function runSandbox(input: SandboxInput): Promise<SandboxResult> {
  const { code, testCode } = input;
  if (typeof code !== "string" || typeof testCode !== "string") {
    throw new TypeError("runSandbox: code and testCode must be strings");
  }
  if (Buffer.byteLength(code) > MAX_SOURCE_BYTES || Buffer.byteLength(testCode) > MAX_SOURCE_BYTES) {
    throw new RangeError(`runSandbox: source exceeds ${MAX_SOURCE_BYTES} bytes`);
  }
  const timeoutMs = Math.min(Math.max(input.timeoutMs ?? SANDBOX_TIMEOUT_MS, 500), SANDBOX_TIMEOUT_MS);
  const { runner, command, args } = resolveRunner();

  // realpath: on macOS tmpdir() is a symlink (/var → /private/var) and stack traces use the real path.
  const sandboxDir = await realpath(await mkdtemp(path.join(tmpdir(), "tachyon-sandbox-")));
  try {
    await writeFile(path.join(sandboxDir, SOLUTION_FILE), code, "utf8");
    await writeFile(path.join(sandboxDir, TEST_FILE), testCode, "utf8");

    const started = performance.now();
    const { stdout, stderr, exitCode, timedOut } = await new Promise<{
      stdout: string;
      stderr: string;
      exitCode: number | null;
      timedOut: boolean;
    }>((resolve) => {
      let out = "";
      let err = "";
      let timedOut = false;
      let settled = false;

      const child = spawn(command, args, {
        cwd: sandboxDir,
        env: sandboxEnv(sandboxDir),
        shell: false,
        detached: true, // own process group so we can kill any grandchildren too
        stdio: ["ignore", "pipe", "pipe"],
      });

      const killGroup = () => {
        if (child.pid === undefined) return;
        try {
          process.kill(-child.pid, "SIGKILL");
        } catch {
          try {
            child.kill("SIGKILL");
          } catch {
            /* already gone */
          }
        }
      };

      const timer = setTimeout(() => {
        timedOut = true;
        killGroup();
      }, timeoutMs);

      child.stdout.on("data", (chunk: Buffer) => (out = appendCapped(out, chunk)));
      child.stderr.on("data", (chunk: Buffer) => (err = appendCapped(err, chunk)));

      const finish = (exitCode: number | null, extraErr = "") => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        killGroup(); // reap anything the test left running in the group
        resolve({ stdout: out, stderr: err + extraErr, exitCode, timedOut });
      };

      child.on("error", (e) => finish(null, `\n[sandbox] failed to spawn test runner: ${e.message}`));
      child.on("close", (code) => finish(code));
    });
    const durationMs = Math.round(performance.now() - started);

    const total = readCount(stdout, "tests") ?? 0;
    const pass = readCount(stdout, "pass") ?? 0;
    const fail = readCount(stdout, "fail") ?? (total > 0 ? total - pass : 0);
    const cancelled = readCount(stdout, "cancelled") ?? 0;

    const passed = !timedOut && exitCode === 0 && total > 0 && fail === 0 && cancelled === 0;
    const timeoutNote = timedOut ? `\n[sandbox] killed after ${timeoutMs}ms timeout` : "";
    const finalStderr = stderr + timeoutNote;

    return {
      passed,
      durationMs,
      testsPassed: pass,
      testsFailed: timedOut && total === 0 ? 1 : fail + cancelled,
      testsTotal: total,
      stdout,
      stderr: finalStderr,
      failureSummary: passed ? "" : buildFailureSummary(stdout, finalStderr, sandboxDir),
      exitCode,
      timedOut,
      runner,
    };
  } finally {
    await rm(sandboxDir, { recursive: true, force: true }).catch(() => {});
  }
}
