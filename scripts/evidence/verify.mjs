#!/usr/bin/env node
// Keyless evidence run: re-executes the real sandbox checks and the race-orchestration tests
// (scripted model output, real sandbox) and prints how many checks passed.
//
//   node scripts/evidence/verify.mjs
//
// Needs Node 22+ and `npm ci`. No API keys. Exits non-zero on any failure.

import { spawnSync } from "node:child_process";

const runs = [
  { name: "verify:scenarios", script: "verify:scenarios", expect: "PASS: Phase 1 verified." },
  { name: "race:smoke", script: "race:smoke", expect: "PASS: race orchestration verified" },
];

let failed = 0;
for (const run of runs) {
  const started = Date.now();
  const res = spawnSync("npm", ["run", "-s", run.script], { encoding: "utf8", env: { ...process.env, NO_COLOR: "1" } });
  const out = `${res.stdout ?? ""}${res.stderr ?? ""}`;
  const checks = out.split("\n").filter((l) => l.startsWith("  ok ")).length;
  const ok = res.status === 0 && out.includes(run.expect);
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${run.name.padEnd(18)} ${checks} checks passed in ${((Date.now() - started) / 1000).toFixed(1)}s`);
  if (!ok) console.log(out.split("\n").slice(-12).join("\n"));
}
console.log(`\n${runs.length - failed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
