// Browser client for POST /api/race (EventSource can't POST, so we parse SSE from fetch).

import type { RaceEvent, RaceRequest } from "./types";

export async function streamRace(
  body: RaceRequest,
  onEvent: (event: RaceEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const response = await fetch("/api/race", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok || !response.body) {
    let message = `Race request failed (HTTP ${response.status})`;
    let kind: "setup" | "input" | "runtime" = "runtime";
    try {
      const json = (await response.json()) as Partial<{ message: string; kind: typeof kind }>;
      if (json.message) message = json.message;
      if (json.kind) kind = json.kind;
    } catch {
      /* non-JSON error body */
    }
    onEvent({ type: "race:error", message, kind });
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let boundary = buffer.indexOf("\n\n");
    while (boundary !== -1) {
      const block = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const data = block
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trimStart())
        .join("\n");
      if (data) onEvent(JSON.parse(data) as RaceEvent);
      boundary = buffer.indexOf("\n\n");
    }
  }
}
