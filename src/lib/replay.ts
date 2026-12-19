// Shareable race replays: a finished race's timed SSE events are compressed into the URL hash
// of /replay. Pure Web APIs, client-safe (no Node imports, nothing sent to the server).

import type { RaceEvent } from "./types";

/** One recorded SSE event, with `t` = ms since the race:start event arrived. */
export interface TimedEvent {
  t: number;
  e: RaceEvent;
}

export const REPLAY_HASH_PREFIX = "r=";

const INVALID = "This replay link is invalid or incomplete.";

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(code: string): Uint8Array {
  if (!code || !/^[A-Za-z0-9_-]+$/.test(code)) throw new Error(INVALID);
  let b64 = code.replace(/-/g, "+").replace(/_/g, "/");
  while (b64.length % 4 !== 0) b64 += "=";
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function readAll(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      total += value.length;
    }
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

/** JSON → UTF-8 → deflate-raw → base64url (unpadded). */
export async function encodeReplay(events: TimedEvent[]): Promise<string> {
  if (typeof CompressionStream === "undefined") {
    throw new Error("Replay compression is not supported in this browser.");
  }
  const input = new TextEncoder().encode(JSON.stringify(events));
  const cs = new CompressionStream("deflate-raw");
  const output = readAll(cs.readable);
  output.catch(() => {}); // surfaced when awaited below; avoid an unhandled rejection if the writer fails first
  const writer = cs.writable.getWriter();
  await writer.write(input);
  await writer.close();
  return bytesToBase64Url(await output);
}

/** base64url → inflate-raw → UTF-8 → JSON. Throws a friendly error for anything malformed. */
export async function decodeReplay(code: string): Promise<TimedEvent[]> {
  try {
    if (typeof DecompressionStream === "undefined") throw new Error(INVALID);
    const bytes = base64UrlToBytes(code);
    const ds = new DecompressionStream("deflate-raw");
    const output = readAll(ds.readable);
    output.catch(() => {}); // surfaced when awaited below; avoid an unhandled rejection if the writer fails first
    const writer = ds.writable.getWriter();
    try {
      await writer.write(bytes as unknown as Uint8Array<ArrayBuffer>);
      await writer.close();
    } catch {
      // The stream rejects `output` too; awaiting it below throws the friendly error.
    }
    const json = new TextDecoder("utf-8", { fatal: true }).decode(await output);
    const data: unknown = JSON.parse(json);
    if (!Array.isArray(data)) throw new Error(INVALID);
    for (const item of data) {
      if (typeof item !== "object" || item === null) throw new Error(INVALID);
      const { t, e } = item as { t?: unknown; e?: unknown };
      if (typeof t !== "number" || !Number.isFinite(t)) throw new Error(INVALID);
      if (typeof e !== "object" || e === null || typeof (e as { type?: unknown }).type !== "string") {
        throw new Error(INVALID);
      }
    }
    return data as TimedEvent[];
  } catch {
    throw new Error(INVALID);
  }
}

/** Full shareable URL: `${origin}/replay#r=<code>`. */
export async function buildReplayUrl(events: TimedEvent[], origin?: string): Promise<string> {
  const base = origin ?? window.location.origin;
  const code = await encodeReplay(events);
  return `${base}/replay#${REPLAY_HASH_PREFIX}${code}`;
}
