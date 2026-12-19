import { resolveEscalation } from "@/lib/escalation";
import { getFireworksConfig, streamFireworks } from "@/lib/fireworks";
import { laneModelsFromEnv } from "@/lib/lanes";
import { runRace } from "@/lib/racer";
import { RACE_LIMIT, checkRateLimit, clientIp, rateLimitDisabled, rateLimitHeaders } from "@/lib/rateLimit";
import type { RaceEvent, RaceRequest } from "@/lib/types";
import { readSourcePair } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

function jsonError(message: string, kind: "setup" | "input", status: number) {
  return Response.json({ type: "race:error", kind, message } satisfies RaceEvent, { status });
}

/** POST /api/race → text/event-stream of RaceEvent JSON objects (`data: {...}\n\n`). */
export async function POST(request: Request) {
  if (!rateLimitDisabled()) {
    const limit = checkRateLimit(`race:${clientIp(request.headers)}`, RACE_LIMIT);
    if (!limit.ok) {
      return Response.json(
        { type: "race:error", kind: "runtime", message: `Too many races from this address. Try again in ${limit.retryAfterSec}s.` } satisfies RaceEvent,
        { status: 429, headers: rateLimitHeaders(limit) },
      );
    }
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON body.", "input", 400);
  }
  const pair = readSourcePair(body);
  if (typeof pair === "string") return jsonError(pair, "input", 400);
  const raw = body as Record<string, unknown>;
  const raceRequest: RaceRequest = {
    ...pair,
    scenarioId: typeof raw.scenarioId === "string" ? raw.scenarioId : undefined,
    filename: typeof raw.filename === "string" ? raw.filename.slice(0, 120) : undefined,
    forceEscalationDemo: raw.forceEscalationDemo === true,
    stopOnFirstGreen: raw.stopOnFirstGreen === true,
  };

  const fw = getFireworksConfig();
  if (!fw.configured) {
    return jsonError("FIREWORKS_API_KEY is not set. Add it to .env.local and restart the dev server.", "setup", 503);
  }

  const encoder = new TextEncoder();
  const abort = new AbortController();
  request.signal.addEventListener("abort", () => abort.abort());

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true; // client went away
        }
      };
      const emit = (event: RaceEvent) => send(`data: ${JSON.stringify(event)}\n\n`);
      const heartbeat = setInterval(() => send(": ping\n\n"), 15_000);
      try {
        await runRace(
          raceRequest,
          emit,
          {
            fastStreamer: streamFireworks,
            fastModel: fw.fastModel,
            laneModels: laneModelsFromEnv(process.env),
            escalation: resolveEscalation(),
          },
          abort.signal,
        );
      } catch (err) {
        emit({ type: "race:error", kind: "runtime", message: err instanceof Error ? err.message : String(err) });
      } finally {
        clearInterval(heartbeat);
        closed = true;
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      }
    },
    cancel() {
      abort.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
