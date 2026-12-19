import { NextResponse } from "next/server";
import { VERIFY_LIMIT, checkRateLimit, clientIp, rateLimitDisabled, rateLimitHeaders } from "@/lib/rateLimit";
import { runSandbox } from "@/lib/sandbox";
import type { StabilityInfo, VerifyResponse } from "@/lib/types";
import { readSourcePair } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Standalone sandbox run: baseline preview, "Apply & Re-verify", flake check (runs>1) and duels. */
export async function POST(request: Request) {
  if (!rateLimitDisabled()) {
    const limit = checkRateLimit(`verify:${clientIp(request.headers)}`, VERIFY_LIMIT);
    if (!limit.ok) {
      return NextResponse.json(
        { error: `Too many sandbox runs from this address. Try again in ${limit.retryAfterSec}s.` },
        { status: 429, headers: rateLimitHeaders(limit) },
      );
    }
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const input = readSourcePair(body);
  if (typeof input === "string") return NextResponse.json({ error: input }, { status: 400 });
  const raw = body as Record<string, unknown>;
  const requested = typeof raw.runs === "number" && Number.isFinite(raw.runs) ? Math.trunc(raw.runs) : 1;
  const runs = Math.min(3, Math.max(1, requested));
  try {
    if (runs === 1) {
      const result: VerifyResponse = await runSandbox(input);
      return NextResponse.json(result);
    }
    // Flake check: run the same patch in fresh sandboxes, one after another.
    const results = [];
    for (let i = 0; i < runs; i++) results.push(await runSandbox(input));
    const passedCount = results.filter((r) => r.passed).length;
    const stability: StabilityInfo = {
      runs,
      passed: passedCount,
      results: results.map((r) => ({
        passed: r.passed,
        durationMs: r.durationMs,
        testsPassed: r.testsPassed,
        testsTotal: r.testsTotal,
      })),
    };
    const response: VerifyResponse = { ...results[0], passed: passedCount === runs, stability };
    return NextResponse.json(response);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
