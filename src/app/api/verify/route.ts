import { NextResponse } from "next/server";
import { runSandbox } from "@/lib/sandbox";
import type { VerifyResponse } from "@/lib/types";
import { readSourcePair } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Standalone sandbox run: used for the baseline preview and "Apply & Re-verify". */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const input = readSourcePair(body);
  if (typeof input === "string") return NextResponse.json({ error: input }, { status: 400 });
  try {
    const result: VerifyResponse = await runSandbox(input);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
