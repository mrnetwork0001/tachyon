// Phase 1 verification: prove every preloaded scenario genuinely FAILS in the real sandbox,
// that each test suite is satisfiable (reference fix PASSES), and that the sandbox's safety
// guarantees hold (timeout kill, env isolation, temp-dir cleanup).
//
//   npm run verify:scenarios          (add --verbose for full stdout/stderr)

import { readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { runSandbox } from "../src/lib/sandbox";
import { SCENARIOS } from "../src/lib/scenarios";

const verbose = process.argv.includes("--verbose");
let problems = 0;

const indent = (text: string, prefix = "    │ ") =>
  (text.trim() || "(empty)").split("\n").map((line) => prefix + line).join("\n");

function check(ok: boolean, label: string) {
  if (!ok) problems++;
  console.log(`  ${ok ? "ok" : "UNEXPECTED"} ${label}`);
}

async function countSandboxDirs(): Promise<number> {
  return (await readdir(tmpdir())).filter((name) => name.startsWith("tachyon-sandbox-")).length;
}

async function main() {
  const dirsBefore = await countSandboxDirs();
  console.log(`Tachyon Phase 1 sandbox verification — node ${process.version}\n`);

  console.log("━━ 1. Baseline: buggy scenarios must FAIL ━━");
  for (const scenario of SCENARIOS) {
    const r = await runSandbox({ code: scenario.code, testCode: scenario.testCode });
    console.log(`\n▶ ${scenario.title} [${scenario.id}]`);
    console.log(
      `  runner=${r.runner} exit=${r.exitCode} durationMs=${r.durationMs} ` +
        `tests: ${r.testsPassed}/${r.testsTotal} passed, ${r.testsFailed} failed`,
    );
    check(!r.passed && r.testsFailed > 0 && !r.timedOut, "genuinely FAILS (real assertion failures, no timeout)");
    console.log("  stderr:");
    console.log(indent(verbose ? r.stderr : r.stderr.slice(0, 600)));
    console.log("  failure summary (from test runner):");
    console.log(indent(verbose ? r.stdout : r.failureSummary.split("\n").slice(0, 40).join("\n")));
  }

  console.log("\n━━ 2. Satisfiability: reference fixes must PASS ━━");
  for (const scenario of SCENARIOS) {
    const code = await readFile(path.join(__dirname, "reference", `${scenario.id}.ts`), "utf8");
    const r = await runSandbox({ code, testCode: scenario.testCode });
    check(r.passed, `${scenario.id}: ${r.testsPassed}/${r.testsTotal} passed in ${r.durationMs}ms`);
    if (!r.passed) console.log(indent(r.failureSummary));
  }

  console.log("\n━━ 3. Parallel load: 5 concurrent sandboxes (race-like) ━━");
  const t0 = performance.now();
  const parallel = await Promise.all(
    Array.from({ length: 5 }, (_, i) => {
      const s = SCENARIOS[i % SCENARIOS.length];
      return runSandbox({ code: s.code, testCode: s.testCode });
    }),
  );
  const wall = Math.round(performance.now() - t0);
  const sum = parallel.reduce((acc, r) => acc + r.durationMs, 0);
  check(parallel.every((r) => !r.passed), `5 parallel runs all FAIL — wall ${wall}ms vs ${sum}ms summed`);

  console.log("\n━━ 4. Sandbox safety ━━");
  const loop = await runSandbox({
    code: "export function spin(): void { for (;;) {} }\n",
    testCode: 'import { test } from "node:test";\nimport { spin } from "./solution";\ntest("hangs", () => spin());\n',
  });
  check(
    loop.timedOut && !loop.passed && loop.durationMs < 9000,
    `infinite loop killed by timeout (timedOut=${loop.timedOut}, ${loop.durationMs}ms)`,
  );

  process.env.FIREWORKS_API_KEY = process.env.FIREWORKS_API_KEY ?? "sentinel-should-not-leak";
  const env = await runSandbox({
    code: "export const leaked = Object.keys(process.env).filter((k) => /KEY|TOKEN|SECRET/i.test(k));\n",
    testCode:
      'import { test } from "node:test";\nimport assert from "node:assert/strict";\nimport { leaked } from "./solution";\n' +
      'test("no secrets in sandbox env", () => assert.deepEqual(leaked, []));\n',
  });
  check(env.passed, "API keys / secrets are not visible inside the sandbox");

  const broken = await runSandbox({
    code: "export function add(a: number, b: number) { return a + ; }\n",
    testCode: 'import { test } from "node:test";\nimport { add } from "./solution";\ntest("x", () => add(1, 2));\n',
  });
  check(!broken.passed && broken.testsFailed > 0, `syntax error in candidate reported as FAIL (${broken.durationMs}ms)`);

  const dirsAfter = await countSandboxDirs();
  check(dirsAfter === dirsBefore, `temp dirs cleaned up (tachyon-sandbox-* before=${dirsBefore}, after=${dirsAfter})`);

  console.log(problems === 0 ? "\nPASS: Phase 1 verified." : `\nFAIL: ${problems} unexpected result(s).`);
  process.exit(problems === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
