#!/usr/bin/env node
// Keyless live checks against a running Tachyon instance (local or deployed). No API keys needed:
// the sandbox endpoint runs real tests on whatever code it is sent.
//
//   node scripts/evidence/check-live.mjs [base-url]     (default http://localhost:3001)
//
// Prints one line per check and "N passed, M failed". Exits non-zero on any failure.

const base = (process.argv[2] ?? "http://localhost:3001").replace(/\/$/, "");
let passed = 0;
let failed = 0;

function report(ok, label, detail = "") {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
}

async function postVerify(body) {
  const res = await fetch(`${base}/api/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

const testCode = 'import test from "node:test";\nimport assert from "node:assert/strict";\nimport { add } from "./solution";\ntest("adds", () => assert.equal(add(2, 3), 5));\n';

try {
  for (const path of ["/", "/app", "/replay"]) {
    const res = await fetch(`${base}${path}`);
    report(res.status === 200, `GET ${path}`, `HTTP ${res.status}`);
  }

  const scen = await fetch(`${base}/api/scenarios`).then((r) => r.json());
  report(Array.isArray(scen.scenarios) && scen.scenarios.length === 4, "GET /api/scenarios lists 4 bugs", `${scen.scenarios?.length ?? 0} scenarios`);
  report(
    typeof scen.config?.fastModel === "string" && scen.config.fastModel.length > 0,
    "lane model configured",
    `${scen.config?.fastModel ?? "none"} · Fireworks key ${scen.config?.fireworksConfigured ? "present" : "NOT set on this instance"}`,
  );

  const good = await postVerify({ code: "export const add = (a: number, b: number) => a + b;\n", testCode });
  report(good.status === 200 && good.json.passed === true && good.json.testsPassed === 1, "sandbox PASS on correct code", `${good.json.testsPassed}/${good.json.testsTotal} tests, runner ${good.json.runner}, ${good.json.durationMs}ms`);

  const bad = await postVerify({ code: "export const add = (a: number, b: number) => a - b;\n", testCode });
  report(bad.status === 200 && bad.json.passed === false && bad.json.testsFailed === 1, "sandbox FAIL on wrong code", `${bad.json.testsPassed}/${bad.json.testsTotal} tests, ${bad.json.durationMs}ms`);
} catch (err) {
  report(false, `request to ${base}`, err instanceof Error ? err.message : String(err));
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
